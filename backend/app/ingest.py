"""Explicit, local-only ETL commands. Never imported by request handlers."""
import argparse
import csv
import json
import logging
import math
import sqlite3
import time
from requests.exceptions import RequestException
from datetime import date, datetime, timezone
from pathlib import Path
from sqlalchemy import Boolean, Date, DateTime, Float, Integer, JSON, select, delete
from .db import Base, SessionLocal
from . import models as m

log = logging.getLogger(__name__)
TABLES = {mapper.class_.__tablename__: mapper.class_ for mapper in Base.registry.mappers
          if mapper.class_ is not m.SyncRun}
ORDER = [table.name for table in Base.metadata.sorted_tables if table.name in TABLES]


def normalize(model, raw):
    columns = model.__table__.columns
    unknown = set(raw) - set(columns.keys())
    if unknown:
        raise ValueError(f"Unknown fields for {model.__tablename__}: {sorted(unknown)}")
    result = {}
    for key, value in raw.items():
        column = columns[key]
        if value is None or (isinstance(value, str) and value.strip().lower() in ("", "null", "nan", "none")):
            value = None
        elif isinstance(column.type, Boolean):
            if str(value).lower() not in ("true", "false", "1", "0"):
                raise ValueError(f"{key} must be true/false or 1/0")
            value = str(value).lower() in ("true", "1")
        elif isinstance(column.type, Integer):
            number = float(value)
            if not math.isfinite(number) or not number.is_integer():
                raise ValueError(f"{key} must be an integer")
            value = int(number)
        elif isinstance(column.type, Float):
            value = float(value)
            if not math.isfinite(value):
                raise ValueError(f"{key} must be finite")
        elif isinstance(column.type, DateTime):
            value = datetime.fromisoformat(str(value))
        elif isinstance(column.type, Date):
            value = date.fromisoformat(str(value)[:10])
        elif isinstance(column.type, JSON):
            value = json.loads(value) if isinstance(value, str) else value
        else:
            value = str(value)
        if value is None and not column.nullable and column.default is None:
            raise ValueError(f"{key} cannot be null")
        result[key] = value
    for column in columns:
        if column.name not in result and column.default is not None and column.default.is_scalar:
            result[column.name] = column.default.arg
        if not column.nullable and column.default is None and column.name not in result:
            raise ValueError(f"Missing required field: {column.name}")
    nonnegative = (*m.Totals.__annotations__.keys(), "age", "wins", "losses", "distance", "period", "seconds_remaining", "home_score", "away_score", "height_cm", "weight_kg")
    for key in nonnegative:
        if key != "provider" and result.get(key) is not None and result[key] < 0:
            raise ValueError(f"{key} cannot be negative")
    for makes, attempts in (("fgm", "fga"), ("fg3m", "fg3a"), ("ftm", "fta")):
        if result.get(makes) is not None and result.get(attempts) is not None and result[makes] > result[attempts]:
            raise ValueError(f"{makes} exceeds {attempts}")
    if model is m.Shot and not (-250 <= result["x"] <= 250 and -52.5 <= result["y"] <= 887.5):
        raise ValueError("Shot coordinate outside source full-court bounds")
    if "season" in result:
        validate_season(result["season"])
    if "season_type" in result and result["season_type"] not in ("Regular Season", "Playoffs"):
        raise ValueError("Unsupported season type")
    return result


def validate_season(season):
    if len(season) != 7 or not season[:4].isdigit() or season[4] != "-" or season[5:] != str(int(season[:4]) + 1)[-2:]:
        raise ValueError("Season must look like 2023-24")
    return season


def upsert(session, model, raw):
    row = normalize(model, raw)
    if model in (m.Shot, m.PlayerGame, m.TeamGame):
        game = session.get(m.Game, row["game_id"])
        if game is None or row["team_id"] not in (game.home_team_id, game.away_team_id):
            raise ValueError("Observation requires a game with the same participating team")
        if model is m.Shot and (row["season"] != game.season or row.get("season_type") != game.season_type):
            raise ValueError("Shot season and season type must match its game")
    keys = [c.name for c in model.__table__.primary_key]
    identity = tuple(row[k] for k in keys)
    existing = session.get(model, identity[0] if len(identity) == 1 else identity)
    if existing:
        for key, value in row.items():
            setattr(existing, key, value)
    else:
        session.add(model(**row))
    session.flush()


def run_import(provider, scope, batches, full_season=None):
    """All data writes are atomic. A failed run is still recorded separately."""
    with SessionLocal() as session:
        run = m.SyncRun(provider=provider, scope=scope)
        session.add(run)
        session.commit()
        run_id = run.id
    count = 0
    try:
        if callable(batches):
            batches = batches()
        with SessionLocal.begin() as session:
            for table in ORDER:
                if table not in batches:
                    continue
                model = TABLES[table]
                if full_season:
                    if "season" not in model.__table__.columns or "provider" not in model.__table__.columns:
                        raise ValueError("Full replacement accepts provider/season-scoped observation tables only")
                    session.execute(delete(model).where(model.season == full_season, model.provider == provider))
                for number, raw in enumerate(batches[table], start=1):
                    if full_season and (raw.get("season") != full_season or raw.get("provider") != provider):
                        raise ValueError("Replacement row is outside requested provider/season scope")
                    try:
                        upsert(session, model, raw)
                    except Exception as exc:
                        raise ValueError(f"{table} row {number}: {exc}") from exc
                    count += 1
            run = session.get(m.SyncRun, run_id)
            run.status, run.row_count, run.finished_at = "success", count, datetime.now(timezone.utc)
    except Exception as exc:
        with SessionLocal.begin() as session:
            run = session.get(m.SyncRun, run_id)
            run.status, run.error, run.finished_at = "failed", str(exc)[:1000], datetime.now(timezone.utc)
        raise
    log.info("Imported %s rows: %s", count, scope)
    return count


def csv_rows(path):
    with Path(path).open(encoding="utf-8-sig", newline="") as source:
        yield from csv.DictReader(source)


def sqlite_rows(path, table):
    with sqlite3.connect(f"{Path(path).resolve().as_uri()}?mode=ro", uri=True) as source:
        source.row_factory = sqlite3.Row
        for row in source.execute(f'SELECT * FROM "{table}"'):
            yield dict(row)


def load_path(path, table=None):
    path = Path(path)
    if path.is_dir():
        return {name: csv_rows(path / f"{name}.csv")
                for name in ORDER if (path / f"{name}.csv").exists()}
    if path.suffix.lower() in (".sqlite", ".db", ".sqlite3"):
        with sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True) as source:
            source.row_factory = sqlite3.Row
            available = {r[0] for r in source.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            # names come only from the internal allowlist, never from user SQL.
            return {name: sqlite_rows(path, name)
                    for name in ORDER if name in available}
    if table not in TABLES:
        raise ValueError("A canonical table is required for a single CSV")
    return {table: csv_rows(path)}


class NBAProvider:
    def __init__(self, interval=1.0, attempts=3):
        self.interval, self.attempts, self.last = interval, attempts, 0.0

    def fetch(self, endpoint, **kwargs):
        for attempt in range(self.attempts):
            time.sleep(max(0, self.interval - (time.monotonic() - self.last)))
            self.last = time.monotonic()
            try:
                return endpoint(timeout=30, **kwargs).get_data_frames()
            except (RequestException, ValueError):
                if attempt == self.attempts - 1:
                    raise
                log.warning("Provider request failed; retry %s", attempt + 1)
                time.sleep(2 ** attempt)


def nba_batches(season, season_type="Regular Season", shots_player=None):
    from nba_api.stats.static import teams
    from nba_api.stats.endpoints import (leaguedashplayerstats, leaguedashteamstats,
                                         leaguegamelog, shotchartdetail)
    validate_season(season)
    provider = NBAProvider()
    batches = {"seasons": [{"id": season, "start_year": int(season[:4])}],
               "teams": [{"id": str(t["id"]), "name": t["full_name"], "abbreviation": t["abbreviation"]}
                         for t in teams.get_teams()]}
    fields = {"GP": "games", "MIN": "minutes", **{k.upper(): k for k in m.Totals.__annotations__ if k not in ("games", "minutes", "provider", "possessions")}}
    common = dict(season=season, season_type_all_star=season_type)
    if shots_player:
        records = provider.fetch(shotchartdetail.ShotChartDetail, player_id=int(shots_player), team_id=0,
                                 context_measure_simple="FGA", season_nullable=season,
                                 season_type_all_star=season_type)[0].to_dict("records")
        with SessionLocal() as session:
            known_games = set(session.scalars(select(m.Game.id).where(m.Game.season == season, m.Game.season_type == season_type)))
        missing_games = {str(r["GAME_ID"]) for r in records} - known_games
        if missing_games:
            log.warning("Skipping shots for %s games without verified home/away metadata", len(missing_games))
        batches["shot_attempts"] = [dict(provider="nba", game_id=str(r["GAME_ID"]), event_id=str(r["GAME_EVENT_ID"]),
            player_id=str(r["PLAYER_ID"]), team_id=str(r["TEAM_ID"]), season=season, season_type=season_type,
            x=r["LOC_X"], y=r["LOC_Y"], made=bool(r["SHOT_MADE_FLAG"]), shot_value=3 if r["SHOT_TYPE"].startswith("3") else 2,
            zone=r["SHOT_ZONE_BASIC"], distance=r["SHOT_DISTANCE"], period=r["PERIOD"],
            seconds_remaining=int(r["MINUTES_REMAINING"])*60+int(r["SECONDS_REMAINING"])) for r in records if str(r["GAME_ID"]) in known_games]
    else:
        player_rows = provider.fetch(leaguedashplayerstats.LeagueDashPlayerStats, per_mode_detailed="Totals", **common)[0].to_dict("records")
        batches["players"] = [{"id": str(r["PLAYER_ID"]), "name": r["PLAYER_NAME"]} for r in player_rows]
        batches["player_season_stats"] = [dict(player_id=str(r["PLAYER_ID"]), season=season, season_type=season_type,
             scope="total", team_id=str(r["TEAM_ID"]) if r["TEAM_ID"] else None, age=r.get("AGE"), provider="nba",
             **{target: r.get(source) for source, target in fields.items()}) for r in player_rows]
        team_rows = provider.fetch(leaguedashteamstats.LeagueDashTeamStats, per_mode_detailed="Totals", **common)[0].to_dict("records")
        batches["team_season_stats"] = [dict(team_id=str(r["TEAM_ID"]), season=season, season_type=season_type,
            wins=r["W"], losses=r["L"], provider="nba", **{target: r.get(source) for source, target in fields.items()}) for r in team_rows]
        logs = provider.fetch(leaguegamelog.LeagueGameLog, player_or_team_abbreviation="T", **common)[0]
        games = []
        for game_id, group in logs.groupby("GAME_ID"):
            home = group[group.MATCHUP.str.contains("vs.", regex=False)]
            away = group[group.MATCHUP.str.contains("@", regex=False)]
            if len(home) == len(away) == 1:
                h, a = home.iloc[0], away.iloc[0]
                games.append(dict(id=str(game_id), season=season, season_type=season_type, date=str(h.GAME_DATE)[:10],
                    home_team_id=str(h.TEAM_ID), away_team_id=str(a.TEAM_ID), home_score=int(h.PTS), away_score=int(a.PTS), provider="nba"))
        batches["games"] = games
        valid_games = {g["id"] for g in games}
        skipped = len(logs) - sum(str(r["GAME_ID"]) in valid_games for r in logs.to_dict("records"))
        if skipped:
            log.warning("Skipped %s team-game rows with ambiguous home/away designation; no home team inferred", skipped)
        batches["team_game_stats"] = [dict(team_id=str(r["TEAM_ID"]), game_id=str(r["GAME_ID"]), games=1, provider="nba",
             **{target: r.get(source) for source, target in fields.items() if target != "games"}) for r in logs.to_dict("records") if str(r["GAME_ID"]) in valid_games]
    return batches


def nba_sync(season, season_type="Regular Season", shots_player=None):
    return run_import("nba", f"{season}/{season_type}/" + (f"shots/{shots_player}" if shots_player else "base"),
                      lambda: nba_batches(season, season_type, shots_player))


def main():
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="CourtVision data import and sync")
    commands = parser.add_subparsers(dest="command", required=True)
    imp = commands.add_parser("import")
    imp.add_argument("path")
    imp.add_argument("--table", choices=sorted(TABLES))
    imp.add_argument("--provider", default="import")
    imp.add_argument("--replace-season", help="Replace only rows for this provider and season")
    nba = commands.add_parser("nba")
    nba.add_argument("--season", required=True)
    nba.add_argument("--season-type", choices=["Regular Season", "Playoffs"], default="Regular Season")
    nba.add_argument("--shots-player", action="append", help="Sync actual shots for a player ID; repeat for multiple players")
    commands.add_parser("fixture", help="Explicit synthetic development data; never NBA facts")
    args = parser.parse_args()
    if args.command == "import":
        batches = load_path(args.path, args.table)
        if not batches:
            parser.error("No canonical tables found; map the source schema first")
        def with_provider(rows):
            for row in rows:
                yield {**row, "provider": args.provider}
        batches = {name: with_provider(rows) if "provider" in TABLES[name].__table__.columns else rows
                   for name, rows in batches.items()}
        run_import(args.provider, str(args.path), batches, args.replace_season)
    elif args.command == "nba":
        for player in args.shots_player or [None]:
            nba_sync(args.season, args.season_type, player)
    else:
        from .fixture import fixture
        run_import("synthetic", "development fixture", fixture())


if __name__ == "__main__":
    main()
