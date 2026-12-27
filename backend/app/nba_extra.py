"""Optional enrichment; only explicit CLI invocation can call providers."""
import argparse
from sqlalchemy import select
from . import models as m
from .db import SessionLocal
from .ingest import NBAProvider, run_import, validate_season


def enrich(season, season_type="Regular Season"):
    from nba_api.stats.endpoints import leaguedashplayerstats, leaguedashteamstats, leaguedashplayerbiostats
    provider, batches = NBAProvider(), {}
    common = dict(season=validate_season(season), season_type_all_star=season_type, per_mode_detailed="Totals", measure_type_detailed_defense="Advanced")
    player_rows = provider.fetch(leaguedashplayerstats.LeagueDashPlayerStats, **common)[0].to_dict("records")
    team_rows = provider.fetch(leaguedashteamstats.LeagueDashTeamStats, **common)[0].to_dict("records")
    advanced_fields = {"TS_PCT": "ts_pct", "EFG_PCT": "efg_pct", "USG_PCT": "usage_pct", "OFF_RATING": "off_rating",
                       "DEF_RATING": "def_rating", "AST_PCT": "ast_pct", "REB_PCT": "reb_pct", "PACE": "pace"}
    with SessionLocal() as db:
        for key, id_field, rows, model in [("player", "player_id", player_rows, m.PlayerSeason), ("team", "team_id", team_rows, m.TeamSeason)]:
            batches[f"{key}_advanced_stats"] = []
            batches[f"{key}_season_stats"] = []
            for row in rows:
                identity = str(row[f"{key.upper()}_ID"])
                pk = (identity, season, season_type, "total") if key == "player" else (identity, season, season_type)
                stored = db.get(model, pk)
                if stored is None:
                    continue
                batches[f"{key}_advanced_stats"].append({id_field: identity, "season": season, "season_type": season_type,
                    "provider": "nba", **{target: row.get(source) for source, target in advanced_fields.items()}})
                # POSS is provider-observed total possessions in Totals mode; never infer it from minutes.
                if row.get("POSS") is not None:
                    batches[f"{key}_season_stats"].append({id_field: identity, "season": season, "season_type": season_type,
                        **({"scope": "total"} if key == "player" else {}), "possessions": row["POSS"], "provider": "nba"})
        bio = provider.fetch(leaguedashplayerbiostats.LeagueDashPlayerBioStats, season=season,
                             season_type_all_star=season_type)[0].to_dict("records")
        batches["players"] = []
        for row in bio:
            if db.get(m.Player, str(row["PLAYER_ID"])) is not None:
                draft = row.get("DRAFT_YEAR")
                batches["players"].append(dict(id=str(row["PLAYER_ID"]), name=row["PLAYER_NAME"],
                    height_cm=row.get("PLAYER_HEIGHT_INCHES")*2.54 if row.get("PLAYER_HEIGHT_INCHES") else None,
                    weight_kg=float(row["PLAYER_WEIGHT"])*.45359237 if row.get("PLAYER_WEIGHT") else None,
                    draft_year=int(draft) if str(draft).isdigit() else None))
    return run_import("nba", f"{season}/{season_type}/advanced-bio", batches)


def game_logs(season, identity, season_type="Regular Season"):
    from nba_api.stats.endpoints import playergamelog
    from nba_api.stats.static import teams
    records = NBAProvider().fetch(playergamelog.PlayerGameLog, player_id=identity, season=validate_season(season),
                                  season_type_all_star=season_type)[0].to_dict("records")
    team_ids = {t["abbreviation"]: str(t["id"]) for t in teams.get_teams()}
    fields = {"MIN": "minutes", **{key.upper(): key for key in ("pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta")}}
    with SessionLocal() as db:
        known = set(db.scalars(select(m.Game.id).where(m.Game.season == season)))
    rows = [dict(player_id=str(identity), game_id=str(r["Game_ID"]), team_id=team_ids[r["MATCHUP"].split()[0]],
                  games=1, provider="nba", **{target: r.get(source) for source, target in fields.items()}) for r in records
            if str(r["Game_ID"]) in known and r["MATCHUP"].split()[0] in team_ids]
    return run_import("nba", f"{season}/{identity}/game-logs", {"player_game_stats": rows})


def main():
    parser = argparse.ArgumentParser(description="Optional advanced/bio and per-player game-log synchronization")
    parser.add_argument("--season", required=True)
    parser.add_argument("--player-logs")
    parser.add_argument("--season-type", default="Regular Season", choices=["Regular Season", "Playoffs"])
    args = parser.parse_args()
    if args.player_logs:
        game_logs(args.season, args.player_logs, args.season_type)
    else:
        enrich(args.season, args.season_type)


if __name__ == "__main__":
    main()
