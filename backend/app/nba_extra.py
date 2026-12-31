"""Optional enrichment; only explicit CLI invocation can call providers."""
import argparse
import logging
from collections import defaultdict
from sqlalchemy import select
from . import models as m
from .db import SessionLocal
from .ingest import NBAProvider, run_import, validate_season
from .stats import aggregate, COUNTS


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
        known = set(db.scalars(select(m.Game.id).where(m.Game.season == season, m.Game.season_type == season_type)))
    rows = [dict(player_id=str(identity), game_id=str(r["Game_ID"]), team_id=team_ids[r["MATCHUP"].split()[0]],
                  games=1, provider="nba", **{target: r.get(source) for source, target in fields.items()}) for r in records
            if str(r["Game_ID"]) in known and r["MATCHUP"].split()[0] in team_ids]
    return run_import("nba", f"{season}/{season_type}/{identity}/game-logs", {"player_game_stats": rows})


def season_player_batches(db, records, season, season_type):
    totals = {row.player_id: row for row in db.scalars(select(m.PlayerSeason).where(
        m.PlayerSeason.season == season, m.PlayerSeason.season_type == season_type,
        m.PlayerSeason.scope == "total", m.PlayerSeason.provider == "nba",
    ))}
    if not totals:
        raise ValueError("Import NBA season totals before importing league player logs")
    games = {game.id: {game.home_team_id, game.away_team_id} for game in db.scalars(
        select(m.Game).where(m.Game.season == season, m.Game.season_type == season_type)
    )}
    teams = set(db.scalars(select(m.Team.id)))
    grouped = defaultdict(list)
    logs = []
    seen = set()
    for row in records:
        identity, team_id, game_id = (str(row[key]) for key in ("PLAYER_ID", "TEAM_ID", "GAME_ID"))
        if identity not in totals or team_id not in teams:
            continue
        key = (identity, game_id)
        if key in seen:
            raise ValueError(f"Duplicate player game in NBA response: {key}")
        seen.add(key)
        stats = {key: row.get(key.upper()) for key in COUNTS}
        stats.update(games=1, minutes=row.get("MIN"))
        grouped[identity, team_id].append(stats)
        if team_id in games.get(game_id, ()):
            logs.append(dict(player_id=identity, team_id=team_id, game_id=game_id, provider="nba", **stats))
    if not grouped:
        raise ValueError("No NBA player logs matched the imported season totals")
    splits = [dict(player_id=identity, team_id=team_id, scope=team_id, season=season,
                   season_type=season_type, age=totals[identity].age, provider="nba", **aggregate(rows))
              for (identity, team_id), rows in grouped.items()]
    return {"player_game_stats": logs, "player_season_stats": splits}


def season_player_logs(season, season_type="Regular Season"):
    from nba_api.stats.endpoints import leaguegamelog
    def batches():
        frame = NBAProvider().fetch(leaguegamelog.LeagueGameLog,
                                    season=validate_season(season), season_type_all_star=season_type,
                                    player_or_team_abbreviation="P")[0]
        # The provider dataframe represents missing numeric values as NaN.
        records = frame.astype(object).where(frame.notna(), None).to_dict("records")
        with SessionLocal() as db:
            return season_player_batches(db, records, season, season_type)
    return run_import("nba", f"{season}/{season_type}/player-season-logs", batches)


def main():
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="Optional advanced, bio, game-log, and player team-split synchronization")
    parser.add_argument("--season", required=True)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--player-logs")
    modes.add_argument("--player-season-logs", action="store_true",
                       help="Import league player game logs and derive team splits")
    parser.add_argument("--season-type", default="Regular Season", choices=["Regular Season", "Playoffs"])
    args = parser.parse_args()
    if args.player_logs:
        game_logs(args.season, args.player_logs, args.season_type)
    elif args.player_season_logs:
        season_player_logs(args.season, args.season_type)
    else:
        enrich(args.season, args.season_type)


if __name__ == "__main__":
    main()
