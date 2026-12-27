from datetime import date, datetime, timezone
from sqlalchemy import (String, Integer, Float, Boolean, Date, DateTime, ForeignKey,
                        UniqueConstraint, CheckConstraint, Index, JSON)
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base


class Franchise(Base):
    __tablename__ = "franchises"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))


class Team(Base):
    __tablename__ = "teams"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    franchise_id: Mapped[str | None] = mapped_column(ForeignKey("franchises.id"))
    name: Mapped[str] = mapped_column(String(120), index=True)
    abbreviation: Mapped[str] = mapped_column(String(10))
    conference: Mapped[str | None] = mapped_column(String(10))
    color: Mapped[str | None] = mapped_column(String(7))


class Season(Base):
    __tablename__ = "seasons"
    id: Mapped[str] = mapped_column(String(7), primary_key=True)
    start_year: Mapped[int] = mapped_column(Integer)


class Player(Base):
    __tablename__ = "players"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), index=True)
    position: Mapped[str | None] = mapped_column(String(10))
    birth_date: Mapped[date | None] = mapped_column(Date)
    height_cm: Mapped[float | None] = mapped_column(Float)
    weight_kg: Mapped[float | None] = mapped_column(Float)
    draft_year: Mapped[int | None] = mapped_column(Integer)
    debut_year: Mapped[int | None] = mapped_column(Integer)


class Game(Base):
    __tablename__ = "games"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), index=True)
    season_type: Mapped[str] = mapped_column(String(20), default="Regular Season")
    date: Mapped[date] = mapped_column(Date, index=True)
    home_team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"), index=True)
    away_team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"), index=True)
    home_score: Mapped[int | None] = mapped_column(Integer)
    away_score: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="Final")
    quarter_scores: Mapped[dict | None] = mapped_column(JSON)
    provider: Mapped[str] = mapped_column(String(40), default="import")
    __table_args__ = (CheckConstraint("home_team_id <> away_team_id"),)


class Totals:
    games: Mapped[int | None] = mapped_column(Integer)
    minutes: Mapped[float | None] = mapped_column(Float)
    pts: Mapped[float | None] = mapped_column(Float)
    reb: Mapped[float | None] = mapped_column(Float)
    ast: Mapped[float | None] = mapped_column(Float)
    stl: Mapped[float | None] = mapped_column(Float)
    blk: Mapped[float | None] = mapped_column(Float)
    tov: Mapped[float | None] = mapped_column(Float)
    fgm: Mapped[float | None] = mapped_column(Float)
    fga: Mapped[float | None] = mapped_column(Float)
    fg3m: Mapped[float | None] = mapped_column(Float)
    fg3a: Mapped[float | None] = mapped_column(Float)
    ftm: Mapped[float | None] = mapped_column(Float)
    fta: Mapped[float | None] = mapped_column(Float)
    possessions: Mapped[float | None] = mapped_column(Float)
    provider: Mapped[str] = mapped_column(String(40), default="import")


class PlayerSeason(Totals, Base):
    __tablename__ = "player_season_stats"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)
    season_type: Mapped[str] = mapped_column(String(20), primary_key=True, default="Regular Season")
    scope: Mapped[str] = mapped_column(String(40), primary_key=True, default="total")
    team_id: Mapped[str | None] = mapped_column(ForeignKey("teams.id"), index=True)
    age: Mapped[float | None] = mapped_column(Float)
    __table_args__ = (Index("ix_player_season_filter", "season", "team_id", "games"),
                      CheckConstraint("games IS NULL OR games >= 0"),)


class TeamSeason(Totals, Base):
    __tablename__ = "team_season_stats"
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)
    season_type: Mapped[str] = mapped_column(String(20), primary_key=True, default="Regular Season")
    wins: Mapped[int | None] = mapped_column(Integer)
    losses: Mapped[int | None] = mapped_column(Integer)


class PlayerGame(Totals, Base):
    __tablename__ = "player_game_stats"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    game_id: Mapped[str] = mapped_column(ForeignKey("games.id"), primary_key=True)
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"))


class TeamGame(Totals, Base):
    __tablename__ = "team_game_stats"
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"), primary_key=True)
    game_id: Mapped[str] = mapped_column(ForeignKey("games.id"), primary_key=True)


class Advanced:
    ts_pct: Mapped[float | None] = mapped_column(Float)
    efg_pct: Mapped[float | None] = mapped_column(Float)
    usage_pct: Mapped[float | None] = mapped_column(Float)
    off_rating: Mapped[float | None] = mapped_column(Float)
    def_rating: Mapped[float | None] = mapped_column(Float)
    ast_pct: Mapped[float | None] = mapped_column(Float)
    reb_pct: Mapped[float | None] = mapped_column(Float)
    pace: Mapped[float | None] = mapped_column(Float)
    per: Mapped[float | None] = mapped_column(Float)
    win_shares: Mapped[float | None] = mapped_column(Float)
    provider: Mapped[str] = mapped_column(String(40), default="import")


class PlayerAdvanced(Advanced, Base):
    __tablename__ = "player_advanced_stats"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)
    season_type: Mapped[str] = mapped_column(String(20), primary_key=True, default="Regular Season")


class TeamAdvanced(Advanced, Base):
    __tablename__ = "team_advanced_stats"
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)
    season_type: Mapped[str] = mapped_column(String(20), primary_key=True, default="Regular Season")


class Shot(Base):
    __tablename__ = "shot_attempts"
    provider: Mapped[str] = mapped_column(String(40), primary_key=True)
    game_id: Mapped[str] = mapped_column(ForeignKey("games.id"), primary_key=True)
    event_id: Mapped[str] = mapped_column(String(40), primary_key=True)
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"))
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"))
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"))
    season_type: Mapped[str] = mapped_column(String(20), default="Regular Season")
    x: Mapped[float] = mapped_column(Float)
    y: Mapped[float] = mapped_column(Float)
    made: Mapped[bool] = mapped_column(Boolean)
    shot_value: Mapped[int] = mapped_column(Integer)
    zone: Mapped[str | None] = mapped_column(String(80))
    distance: Mapped[float | None] = mapped_column(Float)
    period: Mapped[int | None] = mapped_column(Integer)
    seconds_remaining: Mapped[int | None] = mapped_column(Integer)
    __table_args__ = (CheckConstraint("x >= -250 AND x <= 250 AND y >= -52.5 AND y <= 887.5"),
                      CheckConstraint("shot_value IN (2, 3)"),
                      Index("ix_shot_player_season", "player_id", "season"),
                      Index("ix_shot_team_season", "team_id", "season"),
                      Index("ix_shot_season_zone", "season", "zone"))


class PlayByPlay(Base):
    __tablename__ = "play_by_play_events"
    game_id: Mapped[str] = mapped_column(ForeignKey("games.id"), primary_key=True)
    event_id: Mapped[str] = mapped_column(String(40), primary_key=True)
    period: Mapped[int] = mapped_column(Integer)
    seconds_remaining: Mapped[float] = mapped_column(Float)
    description: Mapped[str] = mapped_column(String(500))
    home_score: Mapped[int | None] = mapped_column(Integer)
    away_score: Mapped[int | None] = mapped_column(Integer)


class Lineup(Base):
    __tablename__ = "lineups"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"))


class LineupMember(Base):
    __tablename__ = "lineup_members"
    lineup_id: Mapped[str] = mapped_column(ForeignKey("lineups.id"), primary_key=True)
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)


class LineupStats(Base):
    __tablename__ = "lineup_stats"
    lineup_id: Mapped[str] = mapped_column(ForeignKey("lineups.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)
    minutes: Mapped[float | None] = mapped_column(Float)
    possessions: Mapped[float | None] = mapped_column(Float)
    off_rating: Mapped[float | None] = mapped_column(Float)
    def_rating: Mapped[float | None] = mapped_column(Float)


class PlayerTeamHistory(Base):
    __tablename__ = "player_team_history"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)


class Draft(Base):
    __tablename__ = "draft_records"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    year: Mapped[int] = mapped_column(Integer)
    round: Mapped[int | None] = mapped_column(Integer)
    pick: Mapped[int | None] = mapped_column(Integer)
    team_id: Mapped[str | None] = mapped_column(ForeignKey("teams.id"))


class Award(Base):
    __tablename__ = "awards"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    season: Mapped[str] = mapped_column(ForeignKey("seasons.id"), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), primary_key=True)


class ProviderID(Base):
    __tablename__ = "provider_ids"
    provider: Mapped[str] = mapped_column(String(40), primary_key=True)
    entity: Mapped[str] = mapped_column(String(20), primary_key=True)
    external_id: Mapped[str] = mapped_column(String(60), primary_key=True)
    canonical_id: Mapped[str] = mapped_column(String(40))


class SyncRun(Base):
    __tablename__ = "sync_history"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider: Mapped[str] = mapped_column(String(40))
    scope: Mapped[str] = mapped_column(String(120))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default="running")
    row_count: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str | None] = mapped_column(String(1000))


# Protect imported observations even when written outside the CLI.
for model in (PlayerSeason, TeamSeason, PlayerGame, TeamGame):
    for column in ("games", "minutes", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "possessions"):
        model.__table__.append_constraint(CheckConstraint(f"{column} IS NULL OR {column} >= 0", name=f"ck_{model.__tablename__}_{column}_nonnegative"))
    for makes, attempts in (("fgm", "fga"), ("fg3m", "fg3a"), ("ftm", "fta")):
        model.__table__.append_constraint(CheckConstraint(f"{makes} IS NULL OR {attempts} IS NULL OR {makes} <= {attempts}", name=f"ck_{model.__tablename__}_{makes}_attempts"))
