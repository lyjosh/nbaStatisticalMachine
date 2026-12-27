import csv
import sqlite3
import pytest
from sqlalchemy import select, func
from app import ingest, models as m
from app.fixture import fixture


def test_idempotent_and_atomic(database):
    ingest.run_import("synthetic", "test", fixture())
    ingest.run_import("synthetic", "test", fixture())
    with database() as db:
        assert db.scalar(select(func.count()).select_from(m.PlayerSeason)) == 18
        assert db.scalar(select(func.count()).select_from(m.Shot)) == 8
    broken = {"players": [{"id": "new", "name": "Should roll back"}],
              "shot_attempts": [{**fixture()["shot_attempts"][0], "x": 999}]}
    with pytest.raises(ValueError, match="coordinate"):
        ingest.run_import("synthetic", "broken", broken)
    with database() as db:
        assert db.get(m.Player, "new") is None
        assert db.scalars(select(m.SyncRun).order_by(m.SyncRun.id.desc())).first().status == "failed"


def test_validation_preserves_ids_and_missing_values():
    raw = dict(fixture()["games"][0], id="0022400010", home_score="")
    row = ingest.normalize(m.Game, raw)
    assert row["id"] == "0022400010" and row["home_score"] is None
    with pytest.raises(ValueError, match="exceeds"):
        ingest.normalize(m.PlayerSeason, {"player_id": "p", "season": "2024-25", "fgm": 5, "fga": 4})
    with pytest.raises(ValueError, match="integer"):
        ingest.normalize(m.TeamSeason, {"team_id": "t", "season": "2024-25", "games": 1.2})
    with pytest.raises(ValueError, match="Unknown fields"):
        ingest.normalize(m.Player, {"id": "p", "name": "A", "fake_metric": 10})


def test_csv_and_sqlite_allowlist(tmp_path):
    path = tmp_path / "players.csv"
    path.write_text('id,name\n0001,Sample\n', encoding="utf-8")
    assert list(ingest.load_path(path, "players")["players"])[0]["id"] == "0001"
    with pytest.raises(ValueError):
        ingest.load_path(path, "players; DROP TABLE players")
    sql = tmp_path / "source.sqlite"
    with sqlite3.connect(sql) as db:
        db.execute("CREATE TABLE players (id TEXT, name TEXT)")
        db.execute("INSERT INTO players VALUES ('0001', 'Sample')")
        db.execute("CREATE TABLE secret (value TEXT)")
    batches = ingest.load_path(sql)
    assert set(batches) == {"players"}
    assert list(batches["players"]) == [{"id": "0001", "name": "Sample"}]


def test_fetch_failure_is_recorded(database):
    def failed_fetch():
        raise TimeoutError("Provider unreachable")
    with pytest.raises(TimeoutError):
        ingest.run_import("nba", "test-network", failed_fetch)
    with database() as db:
        run = db.scalars(select(m.SyncRun)).one()
        assert run.status == "failed" and "unreachable" in run.error


def test_scoped_full_sync_rejects_wrong_season(database):
    ingest.run_import("synthetic", "test", fixture())
    with pytest.raises(ValueError, match="outside"):
        ingest.run_import("synthetic", "replace", {"player_season_stats": fixture()["player_season_stats"]}, "2024-25")
    with database() as db:
        assert db.scalar(select(func.count()).select_from(m.PlayerSeason)) == 18
