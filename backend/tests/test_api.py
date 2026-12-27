import pytest


def test_filters_sort_pagination_and_validation(client):
    response = client.get("/api/players", params={"season": "2024-25", "sort": "pts", "min_pts": 25, "page_size": 2})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 4
    assert len(data["items"]) == 2
    assert data["items"][0]["pts"] >= data["items"][1]["pts"] >= 25
    assert client.get("/api/players?page_size=100000").status_code == 422
    assert client.get("/api/players?sort=invalid").status_code == 422
    assert client.get("/api/players/missing").status_code == 404
    assert "error" in client.get("/api/players/missing").json()
    assert client.get("/api/players?q=%25").json()["total"] == 0


def test_compare_routes_and_denominators(client):
    params = [("selections", "demo-0:2024-25"), ("selections", "demo-1:2023-24"), ("normalization", "per_36")]
    data = client.get("/api/players/compare", params=params).json()
    assert len(data["items"]) == 2
    assert data["items"][0]["pts"] == pytest.approx(1260/1800*36)
    assert client.get("/api/players/compare?selections=demo-0:2024-25").status_code == 422
    data = client.get("/api/players/compare", params=[("selections", "demo-0"), ("selections", "demo-1"), ("comparison", "career")]).json()
    assert data["items"][0]["seasons_available"] == 3


@pytest.mark.parametrize("grouping", ["grid", "zone", "hex"])
def test_aggregation_samples_and_filters(client, grouping):
    data = client.get(f"/api/shots/aggregate?season=2024-25&grouping={grouping}&min_attempts=10").json()
    assert data["total"] == 8
    assert sum(r["attempts"] for r in data["items"]) == 8
    assert sum(r["made"] for r in data["items"]) == 4
    assert all(r["fg_pct"] is None and r["insufficient_sample"] for r in data["items"])
    assert client.get("/api/shots?made=true").json()["total"] == 4
    assert client.get("/api/shots?home=false").json()["total"] == 0
    assert client.get("/api/shots?date_from=2026-01-01&date_to=2025-01-01").status_code == 422


@pytest.mark.parametrize("path", ["/api/health", "/api/metadata/data-coverage", "/api/teams?season=2024-25",
    "/api/teams/demo-east?season=2024-25", "/api/teams/demo-east/stats", "/api/players/demo-0/stats",
    "/api/players/demo-0/game-logs", "/api/players/demo-0/shots", "/api/teams/demo-east/shots",
    "/api/games", "/api/games/demo-game", "/api/games/demo-game/play-by-play",
    "/api/league/leaders?season=2024-25", "/api/league/trends", "/api/league/distributions?season=2024-25",
    "/api/analytics/correlation?season=2024-25", "/openapi.json"])
def test_read_endpoints(client, path):
    assert client.get(path).status_code == 200


def test_cache_invalidates_after_successful_import(client, database):
    from app.ingest import run_import
    path = "/api/players?season=2024-25"
    assert client.get(path).headers["x-cache"] == "MISS"
    assert client.get(path).headers["x-cache"] == "HIT"
    run_import("synthetic", "update", {"players": [{"id": "demo-0", "name": "Updated"}]})
    response = client.get(path)
    assert response.headers["x-cache"] == "MISS"
    assert any(r["name"] == "Updated" for r in response.json()["items"])


def test_cached_response_keeps_request_origin(client):
    path = "/api/players?season=2024-25"
    for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
        response = client.get(path, headers={"Origin": origin})
        assert response.headers["access-control-allow-origin"] == origin


def test_trend_percentages_do_not_hide_missing_observations(client):
    from app.ingest import run_import
    run_import("synthetic", "missing", {"team_season_stats": [{"team_id": "demo-east", "season": "2024-25", "fgm": None}]})
    result = client.get("/api/league/trends").json()["items"][0]
    assert result["fg_pct"] is None


def test_halfcourt_exclusions_are_counted(client):
    from app.ingest import run_import
    from app.fixture import fixture
    shot = {**fixture()["shot_attempts"][0], "event_id": "heave", "y": 700}
    run_import("synthetic", "heave", {"shot_attempts": [shot]})
    result = client.get("/api/shots/aggregate?season=2024-25").json()
    assert result["total"] == 9 and result["outside_halfcourt"] == 1
    assert sum(r["attempts"] for r in result["items"]) == 8
