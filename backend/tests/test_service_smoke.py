"""Run against the dedicated, migrated PostgreSQL and Redis CI services."""
import os

import pytest
from fastapi.testclient import TestClient

from app import cache
from app.db import engine
from app.fixture import fixture
from app.ingest import run_import
from app.main import app


@pytest.mark.skipif(os.getenv("CV_TEST_SERVICES") != "1", reason="requires dedicated PostgreSQL and Redis")
def test_postgres_api_and_redis_invalidation():
    assert engine.dialect.name == "postgresql"
    assert cache.redis_client.ping()
    run_import("synthetic", "service smoke fixture", fixture())
    with TestClient(app) as client:
        shot_path = "/api/shots/aggregate?season=2024-25&grouping=hex&min_attempts=10"
        first = client.get(shot_path)
        assert first.status_code == 200
        assert first.headers["x-cache"] == "MISS"
        data = first.json()
        assert data["total"] == 8
        assert sum(row["attempts"] for row in data["items"]) == 8
        assert all(row["fg_pct"] is None for row in data["items"])
        cache.memory.clear()
        assert client.get(shot_path).headers["x-cache"] == "HIT"

        trend_path = "/api/league/trends"
        assert client.get(trend_path).json()["items"][0]["fg_pct"] is not None
        run_import("synthetic", "service smoke missing shooting data", {
            "team_season_stats": [{"team_id": "demo-east", "season": "2024-25", "fgm": None}],
        })
        updated = client.get(trend_path)
        assert updated.status_code == 200
        assert updated.headers["x-cache"] == "MISS"
        assert updated.json()["items"][0]["fg_pct"] is None
        cache.memory.clear()
        cached = client.get(trend_path)
        assert cached.headers["x-cache"] == "HIT"
        assert cached.json() == updated.json()
