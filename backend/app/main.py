from datetime import date
from typing import Annotated, Literal
from fastapi import FastAPI, Depends, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, func, case, and_, or_
from sqlalchemy.orm import Session, aliased
from sqlalchemy.exc import SQLAlchemyError
import numpy as np
from .db import get_db
from .config import settings
from . import models as m
from .stats import metrics, aggregate, percentile, correlation

app = FastAPI(title="CourtVision Analytics", version="0.1.0", description="Stored basketball observations. Null means unavailable; synthetic data is explicitly labeled.")
from .cache import cached_read
app.middleware("http")(cached_read)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","), allow_methods=["GET"], allow_headers=["*"])
DB = Annotated[Session, Depends(get_db)]
Mode = Literal["per_game", "per_36", "per_100", "totals"]
SeasonType = Literal["Regular Season", "Playoffs"]
METRICS = {"pts", "reb", "ast", "stl", "blk", "tov", "mpg", "fg_pct", "fg3_pct", "ft_pct", "ts_pct", "efg_pct", "games"}


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.status_code, "message": exc.detail}})


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse(status_code=422, content={"error": {"code": 422, "message": "Invalid request", "details": [
        {"field": ".".join(map(str, e["loc"])), "message": e["msg"]} for e in exc.errors()]}})


@app.exception_handler(SQLAlchemyError)
async def database_error(request, exc):
    import logging
    logging.getLogger(__name__).exception("Database operation failed")
    return JSONResponse(status_code=503, content={"error": {"code": 503, "message": "Database unavailable. Check connection and run migrations."}})


def record(obj):
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def require(db, model, identity):
    obj = db.get(model, identity)
    if obj is None:
        raise HTTPException(404, "Record not found")
    return obj


def page(db, query, page_number, page_size):
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    return {"items": [record(row) for row in db.scalars(query.offset((page_number-1)*page_size).limit(page_size))],
            "total": total, "page": page_number, "page_size": page_size}


def rate(a, b):
    return a * 1.0 / func.nullif(b, 0)


def expressions(model, normalization):
    denominator = {"per_game": model.games, "per_36": model.minutes / 36.0,
                   "per_100": model.possessions / 100.0, "totals": 1}[normalization]
    return {**{k: rate(getattr(model, k), denominator) for k in ("pts", "reb", "ast", "stl", "blk", "tov")},
            "fg_pct": rate(model.fgm, model.fga), "fg3_pct": rate(model.fg3m, model.fg3a),
            "ft_pct": rate(model.ftm, model.fta), "ts_pct": rate(model.pts, 2*(model.fga+.44*model.fta)),
            "efg_pct": rate(model.fgm+.5*model.fg3m, model.fga), "mpg": rate(model.minutes, model.games), "games": model.games}


def enrich(db, rows, model, mode):
    items = []
    entity_model = m.Player if model is m.PlayerSeason else m.Team
    identities = {row.player_id if model is m.PlayerSeason else row.team_id for row in rows}
    entities = {entity.id: entity for entity in db.scalars(select(entity_model).where(entity_model.id.in_(identities)))}
    teams = {team.id: team for team in db.scalars(select(m.Team).where(m.Team.id.in_({row.team_id for row in rows if row.team_id})))}
    for row in rows:
        item = metrics(record(row), mode)
        identity = row.player_id if model is m.PlayerSeason else row.team_id
        entity = entities[identity]
        item.update(name=entity.name, id=identity)
        if model is m.PlayerSeason:
            item.update(position=entity.position, height_cm=entity.height_cm, draft_year=entity.draft_year)
        team = teams.get(row.team_id)
        item["team"] = team.abbreviation if team else "TOT"
        items.append(item)
    return items


@app.get("/api/health")
def health(db: DB):
    db.execute(select(1))
    return {"status": "ok"}


def observation_coverage(db, seasons):
    shot_counts = select(m.Shot.season, m.Shot.season_type, func.count(),
                         func.count(m.Shot.player_id.distinct())).group_by(m.Shot.season, m.Shot.season_type)
    log_counts = (select(m.Game.season, m.Game.season_type, func.count(),
                         func.count(m.PlayerGame.player_id.distinct()))
                  .select_from(m.PlayerGame).join(m.Game).group_by(m.Game.season, m.Game.season_type))
    details = {(season, "Regular Season"): {} for season in seasons}
    for season in db.scalars(select(m.Game.season).where(m.Game.season_type == "Playoffs").distinct()):
        details[season, "Playoffs"] = {}
    for key, query in (("shots", shot_counts), ("game_logs", log_counts)):
        for season, season_type, total, players_count in db.execute(query):
            details.setdefault((season, season_type), {}).update({key: total, f"{key}_players": players_count})
    return [{"season": season, "season_type": season_type,
             "shots": 0, "shots_players": 0, "game_logs": 0, "game_logs_players": 0, **details[season, season_type]}
            for season in seasons for season_type in ("Regular Season", "Playoffs") if (season, season_type) in details]


@app.get("/api/metadata/data-coverage")
def coverage(db: DB, include_observation_coverage: bool = False):
    seasons = list(db.scalars(select(m.Season.id).order_by(m.Season.id.desc())))
    runs = list(db.scalars(select(m.SyncRun).order_by(m.SyncRun.id.desc()).limit(10)))
    result = {"seasons": seasons, "players": db.scalar(select(func.count()).select_from(m.Player)),
              "teams": db.scalar(select(func.count()).select_from(m.Team)),
              "games": db.scalar(select(func.count()).select_from(m.Game)),
              "shots": db.scalar(select(func.count()).select_from(m.Shot)),
              "synthetic": bool(db.scalar(select(func.count()).select_from(m.PlayerSeason).where(m.PlayerSeason.provider == "synthetic"))),
              "providers": list(db.scalars(select(m.SyncRun.provider).where(m.SyncRun.status == "success").distinct())),
              "syncs": [record(run) for run in runs],
              "note": "Counts describe imported records. Coverage may be partial. No live provider requests are made by this API."}
    if include_observation_coverage:
        result["observation_coverage"] = observation_coverage(db, seasons)
    return result


def team_player_rows(team_id):
    player_season = m.PlayerSeason
    split = aliased(player_season)
    has_split = select(split.player_id).where(
        split.player_id == player_season.player_id,
        split.season == player_season.season,
        split.season_type == player_season.season_type,
        split.scope != "total",
    ).exists()
    # Legacy NBA totals can carry the last team's ID even for a traded player.
    # Canonical totals may identify a single team when there are no split rows.
    return and_(player_season.team_id == team_id, or_(
        player_season.scope != "total",
        and_(player_season.provider != "nba", ~has_split),
    ))


@app.get("/api/players")
def players(db: DB, season: str | None = None, q: str = "", team: str | None = None, position: str | None = None,
            min_games: int = Query(0, ge=0), min_minutes: float = Query(0, ge=0),
            age_min: float | None = Query(None, ge=0), age_max: float | None = Query(None, ge=0),
            height_min: float | None = Query(None, ge=0), draft_year: int | None = None,
            min_pts: float | None = None, min_fg3_pct: float | None = Query(None, ge=0, le=1),
            min_ts_pct: float | None = Query(None, ge=0, le=1), sort: str = "pts",
            direction: Literal["asc", "desc"] = "desc", normalization: Mode = "per_game",
            season_type: SeasonType = "Regular Season", page_number: int = Query(1, ge=1, alias="page"),
            page_size: int = Query(25, ge=1, le=100)):
    expr = expressions(m.PlayerSeason, normalization)
    if sort not in expr and sort != "name":
        raise HTTPException(422, "Unsupported sort metric")
    query = select(m.PlayerSeason).join(m.Player).where(m.PlayerSeason.season_type == season_type)
    query = query.where(team_player_rows(team) if team else m.PlayerSeason.scope == "total")
    if season:
        query = query.where(m.PlayerSeason.season == season)
    if q:
        query = query.where(m.Player.name.icontains(q, autoescape=True))
    for value, condition in [(position, m.Player.position == position),
                             (draft_year, m.Player.draft_year == draft_year)]:
        if value is not None:
            query = query.where(condition)
    query = query.where(m.PlayerSeason.games >= min_games, m.PlayerSeason.minutes >= min_minutes)
    for value, column, lower in [(age_min, m.PlayerSeason.age, True), (age_max, m.PlayerSeason.age, False),
                                  (height_min, m.Player.height_cm, True), (min_pts, expr["pts"], True),
                                  (min_fg3_pct, expr["fg3_pct"], True), (min_ts_pct, expr["ts_pct"], True)]:
        if value is not None:
            query = query.where(column >= value if lower else column <= value)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    column = m.Player.name if sort == "name" else expr[sort]
    query = query.order_by((column.asc() if direction == "asc" else column.desc()).nulls_last(), m.PlayerSeason.player_id, m.PlayerSeason.season)
    rows = list(db.scalars(query.offset((page_number-1)*page_size).limit(page_size)))
    return {"items": enrich(db, rows, m.PlayerSeason, normalization), "total": total,
            "page": page_number, "page_size": page_size, "normalization": normalization}


def compare_entities(db, kind, selections, mode, comparison, season_type):
    if not 2 <= len(selections) <= 5:
        raise HTTPException(422, "Select two to five entity:season pairs")
    model, entity_model, id_key = (m.PlayerSeason, m.Player, "player_id") if kind == "players" else (m.TeamSeason, m.Team, "team_id")
    items = []
    for selection in selections:
        identity, _, season = selection.partition(":")
        entity = require(db, entity_model, identity)
        query = select(model).where(getattr(model, id_key) == identity, model.season_type == season_type)
        if kind == "players":
            query = query.where(model.scope == "total")
        if comparison == "season":
            if not season:
                raise HTTPException(422, "Each selection requires entity:season")
            query = query.where(model.season == season)
        rows = list(db.scalars(query.order_by(model.season)))
        summary = aggregate([record(row) for row in rows])
        items.append({**metrics(summary, mode), "id": identity, "name": entity.name,
                      "season": season if comparison == "season" else "Imported career", "seasons_available": len(rows),
                      "progression": [{"season": row.season, **metrics(record(row), mode)} for row in rows]})
    if comparison == "season":
        for item in items:
            query = select(model).where(model.season == item["season"], model.season_type == season_type, model.games >= 10)
            if kind == "players":
                query = query.where(model.scope == "total")
            cohort = [metrics(record(row), mode) for row in db.scalars(query)]
            item["percentiles"] = {key: percentile(item.get(key), [r.get(key) for r in cohort])
                                   if (item.get("games") or 0) >= 10 else None for key in ("pts", "reb", "ast", "stl", "blk", "ts_pct")}
            item["percentile_cohort_size"] = len(cohort)
    return {"items": items, "normalization": mode, "comparison": comparison,
            "note": "Career covers imported seasons only. Pace adjustment requires actual possessions. No era equivalence is implied."}


@app.get("/api/players/compare")
def compare_players(db: DB, selections: list[str] = Query(...), normalization: Mode = "per_game",
                    comparison: Literal["season", "career"] = "season", season_type: SeasonType = "Regular Season"):
    return compare_entities(db, "players", selections, normalization, comparison, season_type)


@app.get("/api/teams/compare")
def compare_teams(db: DB, selections: list[str] = Query(...), normalization: Mode = "per_game",
                  comparison: Literal["season", "career"] = "season", season_type: SeasonType = "Regular Season"):
    return compare_entities(db, "teams", selections, normalization, comparison, season_type)


@app.get("/api/players/{identity}")
def player(db: DB, identity: str):
    result = record(require(db, m.Player, identity))
    result["awards"] = [record(r) for r in db.scalars(select(m.Award).where(m.Award.player_id == identity))]
    result["draft"] = record(db.get(m.Draft, identity)) if db.get(m.Draft, identity) else None
    return result


@app.get("/api/players/{identity}/stats")
def player_stats(db: DB, identity: str, season: str | None = None, normalization: Mode = "per_game", season_type: SeasonType = "Regular Season"):
    require(db, m.Player, identity)
    query = select(m.PlayerSeason).where(m.PlayerSeason.player_id == identity, m.PlayerSeason.scope == "total", m.PlayerSeason.season_type == season_type)
    if season:
        query = query.where(m.PlayerSeason.season == season)
    items = enrich(db, list(db.scalars(query.order_by(m.PlayerSeason.season))), m.PlayerSeason, normalization)
    for item in items:
        advanced = db.get(m.PlayerAdvanced, (identity, item["season"], season_type))
        item["advanced"] = record(advanced) if advanced else None
        cohort = [metrics(record(row), normalization) for row in db.scalars(select(m.PlayerSeason).where(
            m.PlayerSeason.season == item["season"], m.PlayerSeason.scope == "total",
            m.PlayerSeason.season_type == season_type, m.PlayerSeason.games >= 10))]
        item["percentiles"] = {key: percentile(item.get(key), [r.get(key) for r in cohort])
                              if (item.get("games") or 0) >= 10 else None for key in ("pts", "reb", "ast", "stl", "blk", "ts_pct")}
        item["percentile_cohort_size"] = len(cohort)
    return {"items": items}


@app.get("/api/players/{identity}/game-logs")
def player_logs(db: DB, identity: str, season: str | None = None, season_type: SeasonType = "Regular Season", page_number: int = Query(1, ge=1, alias="page"), page_size: int = Query(25, ge=1, le=100)):
    require(db, m.Player, identity)
    query = select(m.PlayerGame).join(m.Game).where(m.PlayerGame.player_id == identity, m.Game.season_type == season_type)
    if season:
        query = query.where(m.Game.season == season)
    result = page(db, query.order_by(m.Game.date.desc(), m.Game.id), page_number, page_size)
    result["items"] = [{**metrics(row), "game": record(db.get(m.Game, row["game_id"]))} for row in result["items"]]
    return result


@app.get("/api/teams")
def teams(db: DB, season: str | None = None, q: str = "", season_type: SeasonType = "Regular Season"):
    query = select(m.Team).where(m.Team.name.icontains(q, autoescape=True)).order_by(m.Team.name)
    result = []
    for team in db.scalars(query):
        stats = db.get(m.TeamSeason, (team.id, season, season_type)) if season else None
        result.append({**record(team), "stats": metrics(record(stats)) if stats else None})
    return {"items": result}


@app.get("/api/teams/{identity}")
def team(db: DB, identity: str, season: str | None = None, season_type: SeasonType = "Regular Season"):
    result = record(require(db, m.Team, identity))
    query = select(m.PlayerSeason).where(team_player_rows(identity), m.PlayerSeason.season_type == season_type)
    if season:
        query = query.where(m.PlayerSeason.season == season)
    query = query.order_by(m.PlayerSeason.season.desc(), m.PlayerSeason.minutes.desc().nulls_last(),
                           m.PlayerSeason.player_id).limit(100)
    result["roster"] = enrich(db, list(db.scalars(query)), m.PlayerSeason, "per_game")
    return result


@app.get("/api/teams/{identity}/stats")
def team_stats(db: DB, identity: str, season: str | None = None, normalization: Mode = "per_game", season_type: SeasonType = "Regular Season"):
    require(db, m.Team, identity)
    query = select(m.TeamSeason).where(m.TeamSeason.team_id == identity, m.TeamSeason.season_type == season_type)
    if season:
        query = query.where(m.TeamSeason.season == season)
    items = enrich(db, list(db.scalars(query.order_by(m.TeamSeason.season))), m.TeamSeason, normalization)
    for item in items:
        adv = db.get(m.TeamAdvanced, (identity, item["season"], season_type))
        item["advanced"] = record(adv) if adv else None
    return {"items": items}


def shot_query(season=None, player=None, team=None, game=None, period=None, made=None,
               season_type="Regular Season", opponent=None, date_from=None, date_to=None, home=None, shot_value=None):
    query = select(m.Shot).join(m.Game).where(m.Shot.season_type == season_type)
    for value, column in [(season, m.Shot.season), (player, m.Shot.player_id), (team, m.Shot.team_id),
                           (game, m.Shot.game_id), (period, m.Shot.period), (made, m.Shot.made), (shot_value, m.Shot.shot_value)]:
        if value is not None:
            query = query.where(column == value)
    if opponent:
        query = query.where(or_(and_(m.Game.home_team_id == m.Shot.team_id, m.Game.away_team_id == opponent),
                                and_(m.Game.away_team_id == m.Shot.team_id, m.Game.home_team_id == opponent)))
    if date_from:
        query = query.where(m.Game.date >= date_from)
    if date_to:
        query = query.where(m.Game.date <= date_to)
    if home is not None:
        query = query.where((m.Game.home_team_id == m.Shot.team_id) if home else (m.Game.away_team_id == m.Shot.team_id))
    return query


class ShotFilters:
    def __init__(self, season: str | None = None, player: str | None = None, team: str | None = None,
                 game: str | None = None, period: int | None = Query(None, ge=1, le=20), made: bool | None = None,
                 season_type: SeasonType = "Regular Season", opponent: str | None = None,
                 date_from: date | None = None, date_to: date | None = None, home: bool | None = None,
                 shot_value: int | None = Query(None, ge=2, le=3)):
        if date_from and date_to and date_from > date_to:
            raise HTTPException(422, "date_from must not exceed date_to")
        self.values = locals().copy()
        del self.values["self"]


SF = Annotated[ShotFilters, Depends()]


@app.get("/api/shots/coverage")
def shot_coverage(db: DB, season: str, season_type: SeasonType = "Regular Season",
                  player: str | None = None, team: str | None = None, game: str | None = None):
    shot_scope = shot_query(season=season, season_type=season_type, team=team, game=game)
    scope = shot_scope.subquery()
    players = db.execute(select(scope.c.player_id, m.Player.name, func.count().label("shots"))
                         .join(m.Player, m.Player.id == scope.c.player_id)
                         .group_by(scope.c.player_id, m.Player.name)
                         .order_by(m.Player.name, scope.c.player_id)).mappings()
    items = [dict(row) for row in players]
    selected = db.get(m.Player, player) if player else None
    return {"players": items, "shots": sum(row["shots"] for row in items if not player or row["player_id"] == player),
            "selected_player_name": selected.name if selected else None}


@app.get("/api/shots")
def shots(db: DB, filters: SF, page_number: int = Query(1, ge=1, alias="page"), page_size: int = Query(500, ge=1, le=2000)):
    return page(db, shot_query(**filters.values).order_by(m.Shot.game_id, m.Shot.event_id), page_number, page_size)


@app.get("/api/players/{identity}/shots")
def player_shots(db: DB, identity: str, filters: SF, page_number: int = Query(1, ge=1, alias="page"), page_size: int = Query(500, ge=1, le=2000)):
    require(db, m.Player, identity)
    return page(db, shot_query(**{**filters.values, "player": identity}).order_by(m.Shot.game_id, m.Shot.event_id), page_number, page_size)


@app.get("/api/teams/{identity}/shots")
def team_shots(db: DB, identity: str, filters: SF, page_number: int = Query(1, ge=1, alias="page"), page_size: int = Query(500, ge=1, le=2000)):
    require(db, m.Team, identity)
    return page(db, shot_query(**{**filters.values, "team": identity}).order_by(m.Shot.game_id, m.Shot.event_id), page_number, page_size)


@app.get("/api/shots/aggregate")
def shot_aggregate(db: DB, filters: SF, grouping: Literal["grid", "zone", "hex"] = "hex",
                   bin_size: int = Query(30, ge=10, le=100), min_attempts: int = Query(10, ge=1, le=1000)):
    source = shot_query(**filters.values).subquery()
    total = db.scalar(select(func.count()).select_from(source))
    outside = db.scalar(select(func.count()).select_from(source).where(source.c.y > 417.5))
    if grouping == "zone":
        keys = [source.c.zone.label("zone")]
    elif grouping == "hex":
        # Flat-top axial hex coordinates followed by cube rounding in SQL.
        q = (2.0/3.0 * source.c.x) / bin_size
        r = (-source.c.x/3.0 + 3**.5/3.0 * source.c.y) / bin_size
        s = -q-r
        rq, rr, rs = func.round(q), func.round(r), func.round(s)
        dq, dr, ds = func.abs(rq-q), func.abs(rr-r), func.abs(rs-s)
        hq = case((and_(dq > dr, dq > ds), -rr-rs), else_=rq)
        hr = case((and_(dq <= dr, dr > ds), -rq-rs), else_=rr)
        keys = [hq.label("q"), hr.label("r")]
    else:
        keys = [func.floor(source.c.x/bin_size).label("q"), func.floor(source.c.y/bin_size).label("r")]
    made = func.sum(case((source.c.made.is_(True), 1), else_=0))
    query = select(*keys, func.count().label("attempts"), made.label("made"),
                   func.sum(case((source.c.made.is_(True), source.c.shot_value), else_=0)).label("points"),
                   func.avg(source.c.distance).label("distance")).where(source.c.y <= 417.5).group_by(*keys)
    items = []
    for raw in db.execute(query).mappings():
        row = dict(raw)
        n = row["attempts"]
        row.update(fg_pct=row["made"]/n if n >= min_attempts else None,
                   points_per_shot=row["points"]/n if n >= min_attempts else None,
                   insufficient_sample=n < min_attempts, frequency=n/(total-outside) if total-outside else None,
                   league_fg_pct=None)
        if grouping != "zone":
            row["x"] = bin_size * 1.5 * row["q"] if grouping == "hex" else (row["q"]+.5)*bin_size
            row["y"] = bin_size * 3**.5 * (row["r"]+row["q"]/2) if grouping == "hex" else (row["r"]+.5)*bin_size
        items.append(row)
    return {"items": items, "total": total, "outside_halfcourt": outside, "bin_size": bin_size,
            "min_attempts": min_attempts, "note": "Insufficient samples have null efficiency. League baseline unavailable until a complete reference cohort is imported."}


@app.get("/api/games")
def games(db: DB, season: str | None = None, season_type: SeasonType | None = None, team: str | None = None, date_from: date | None = None,
          date_to: date | None = None, page_number: int = Query(1, ge=1, alias="page"), page_size: int = Query(25, ge=1, le=100)):
    query = select(m.Game)
    if season_type:
        query = query.where(m.Game.season_type == season_type)
    if season:
        query = query.where(m.Game.season == season)
    if team:
        query = query.where(or_(m.Game.home_team_id == team, m.Game.away_team_id == team))
    if date_from:
        query = query.where(m.Game.date >= date_from)
    if date_to:
        query = query.where(m.Game.date <= date_to)
    result = page(db, query.order_by(m.Game.date.desc(), m.Game.id), page_number, page_size)
    for row in result["items"]:
        row["home_team"] = db.get(m.Team, row["home_team_id"]).abbreviation
        row["away_team"] = db.get(m.Team, row["away_team_id"]).abbreviation
    return result


@app.get("/api/games/{identity}")
def game(db: DB, identity: str):
    item = record(require(db, m.Game, identity))
    item["home_team"] = record(db.get(m.Team, item["home_team_id"]))
    item["away_team"] = record(db.get(m.Team, item["away_team_id"]))
    item["players"] = [{**metrics(record(row), "totals"), "name": db.get(m.Player, row.player_id).name}
                       for row in db.scalars(select(m.PlayerGame).where(m.PlayerGame.game_id == identity))]
    item["teams"] = [metrics(record(row), "totals") for row in db.scalars(select(m.TeamGame).where(m.TeamGame.game_id == identity))]
    return item


@app.get("/api/games/{identity}/play-by-play")
def play_by_play(db: DB, identity: str, page_number: int = Query(1, ge=1, alias="page"), page_size: int = Query(100, ge=1, le=500)):
    require(db, m.Game, identity)
    return page(db, select(m.PlayByPlay).where(m.PlayByPlay.game_id == identity).order_by(
        m.PlayByPlay.period, m.PlayByPlay.seconds_remaining.desc(), m.PlayByPlay.event_id), page_number, page_size)


@app.get("/api/league/leaders")
def leaders(db: DB, season: str, metric: str = "pts", min_games: int = Query(0, ge=0), limit: int = Query(10, ge=1, le=100)):
    return players(db, season=season, sort=metric, min_games=min_games, page_number=1, page_size=limit,
                   q="", team=None, position=None, min_minutes=0, age_min=None, age_max=None,
                   height_min=None, draft_year=None, min_pts=None, min_fg3_pct=None, min_ts_pct=None,
                   direction="desc", normalization="per_game", season_type="Regular Season")


@app.get("/api/league/trends")
def trends(db: DB):
    model = m.TeamSeason
    columns = [case((func.count(getattr(model, key)) == func.count(), func.sum(getattr(model, key))), else_=None).label(key)
               for key in ("games", "minutes", "pts", "fgm", "fga", "fg3m", "fg3a", "fta")]
    rows = db.execute(select(model.season, func.count().label("teams"), *columns).where(model.season_type == "Regular Season").group_by(model.season).order_by(model.season)).mappings()
    return {"items": [{**metrics(dict(row)), "cohort": "Imported teams only; may be partial"} for row in rows]}


@app.get("/api/league/distributions")
def distributions(db: DB, season: str, metric: str = "pts", min_games: int = Query(10, ge=0),
                  bins: int = Query(12, ge=3, le=50), normalization: Mode = "per_game"):
    expr = expressions(m.PlayerSeason, normalization)
    if metric not in expr:
        raise HTTPException(422, "Unsupported metric")
    values = [v for v in db.scalars(select(expr[metric]).where(m.PlayerSeason.season == season,
              m.PlayerSeason.scope == "total", m.PlayerSeason.season_type == "Regular Season", m.PlayerSeason.games >= min_games)) if v is not None]
    counts, edges = np.histogram(values, bins=bins) if values else ([], [])
    return {"items": [{"from": float(edges[i]), "to": float(edges[i+1]), "count": int(count)} for i, count in enumerate(counts)],
            "sample_size": len(values), "cohort": "Qualified imported player seasons", "normalization": normalization}


@app.get("/api/analytics/correlation")
def correlations(db: DB, season: str, x: str = "pts", y: str = "ast", min_games: int = Query(10, ge=0)):
    expr = expressions(m.PlayerSeason, "per_game")
    if x not in expr or y not in expr:
        raise HTTPException(422, "Unsupported metric")
    query = select(expr[x], expr[y]).where(m.PlayerSeason.season == season, m.PlayerSeason.scope == "total",
               m.PlayerSeason.season_type == "Regular Season", m.PlayerSeason.games >= min_games)
    pairs = list(db.execute(query))
    return {"x": x, "y": y, "r": correlation([p[0] for p in pairs], [p[1] for p in pairs]),
            "sample_size": sum(a is not None and b is not None for a, b in pairs), "cohort": "Qualified imported players; correlation does not establish causation."}
