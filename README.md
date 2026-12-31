# CourtVision

A local-first basketball analytics application: React + TypeScript, Vite, Tailwind, Radix UI, ECharts, FastAPI, SQLAlchemy, Alembic, PostgreSQL and optional Redis. Explore imported observations through player profiles, team pages, comparisons, shot charts, games and league analysis.

The current implementation is a working initial release across the five planned milestones, **not completion of every feature in the full specification**. See [PROJECT_PLAN.md](PROJECT_PLAN.md) for progress and [HANDOFF.md](HANDOFF.md) for tested behavior and remaining work. Provider records and photographs are not bundled in Git. An empty installation explains how to import data; synthetic fixtures require an explicit command and show a visible banner.

![Desktop dashboard](docs/dashboard-desktop.png)

## Run with Docker

Prerequisites: Docker Engine/Desktop with Compose.

```powershell
Copy-Item .env.example .env
# Set POSTGRES_PASSWORD in .env. The template password is for local development only.
docker compose up --build -d
docker compose exec api python -m app.ingest nba --season 2024-25
docker compose exec api python -m app.nba_extra --season 2024-25
docker compose exec api python -m app.nba_extra --season 2024-25 --player-season-logs
docker compose exec api python -m app.ingest nba --season 2024-25 --shots-player 201939
```

Open [CourtVision](http://localhost:8080) and [OpenAPI documentation](http://localhost:8000/docs). The database persists in a named volume. `docker compose down` stops the stack without removing data. The initial season command retrieves totals and game results; the advanced/bio, league player logs, and shot commands are optional. League player logs populate NBA team filters and rosters. Web requests never contact NBA providers.

Docker configuration is supplied but could not be executed in the initial Windows environment because Docker was not installed. CI includes PostgreSQL migration/ingestion verification.

## Run natively

Prerequisites: Python 3.12+, Node 22+ and npm. SQLite works without any database service; PostgreSQL is recommended for deployment.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.lock.txt
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.ingest nba --season 2024-25
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open [CourtVision](http://127.0.0.1:5173). Vite proxies `/api` to port 8000. API documentation is at [Swagger UI](http://127.0.0.1:8000/docs). On macOS/Linux, use `.venv/bin/python` instead of `.venv\Scripts\python.exe`.

For this provisioned workspace, `.venv` and `frontend/node_modules` already exist. The system provides Node and Python through the Codex runtime but has no global npm. A private npm executable was installed under `.tools/package/bin/npm-cli.js`; use `node .tools/package/bin/npm-cli.js run dev --prefix frontend` from the root. `scripts/dev.ps1 -NoBrowser` starts both processes hidden and writes logs to `.tools`. Run `scripts/stop.ps1` to stop those recorded processes. Standard npm commands remain the portable setup path.

Configuration is read from environment variables or `backend/.env` for native runs. Defaults use `backend/nba.db` when launched from the backend directory. Copy the relevant values from `.env.example`; keep secrets out of Git. Do not run API/ETL from different working directories with relative SQLite URLs.

## Data workflows

Inspect [DATA_SOURCES.md](DATA_SOURCES.md) before selecting a provider. NBA endpoints may be unavailable from some networks. There is no automatic download on application startup and no periodic job registered by this repository.

From `backend`:

```powershell
# Idempotent base-season upserts; rerun to refresh without duplicating records.
python -m app.ingest nba --season 2026-27
# Optional advanced metrics and available biographical fields.
python -m app.nba_extra --season 2026-27
# Season player game logs and team contributions; base import required first.
python -m app.nba_extra --season 2026-27 --player-season-logs
# Actual season shots. Repeat --shots-player to import several players.
python -m app.ingest nba --season 2026-27 --shots-player 201939 --shots-player 1629029
# Import additional historical seasons, or Playoffs using --season-type Playoffs.
python -m app.ingest nba --season 2023-24
# Canonical CSV folder or SQLite database. See docs/IMPORTS.md for mapping.
python -m app.ingest import ../data/export --provider my-source
python -m app.ingest import ../data/export.sqlite --provider my-source
python -m app.ingest import ../data/shots.csv --table shot_attempts --provider my-source
# Explicit provider/season replacement, observation table only.
python -m app.ingest import ../data/shots.csv --table shot_attempts --provider my-source --replace-season 2024-25
# Optional synthetic test data. Use a separate development database.
python -m app.ingest fixture
```

Native commands use your active virtual environment; otherwise substitute the venv Python path. Provider requests use a 30-second timeout, serial spacing, three attempts and backoff. CSV/SQLite imports rollback all observations on invalid input and record the failed run. Sync history invalidates read caches. Failed provider fetches do not erase stored observations. Ambiguous home/away game metadata is skipped and logged; associated shots/game logs are excluded until that metadata is corrected. Canonical imports can supply corrected game metadata.

## Implemented views

- Dashboard: database coverage, category leaders, standings, latest imported games and season scoring trend.
- Players/leaderboards: server-side filtering, rate sorting, paginated results, configurable columns, team-specific contributions, page CSV export, URL filters, profiles, career chart, favorites, recent profiles and imported advanced metrics.
- Teams: directory, season record, roster/contributions and historical totals.
- Comparisons: two to five player/team selections, independent seasons, imported career mode, totals/per-game/per-36/per-100, tables, grouped bars and shooting radar, bookmarkable URLs and local saves.
- Shots: accurate SVG half-court, made/miss scatter, SQL hex aggregation, density, zone FG%, frequency and points per shot; player/team/game/opponent/date/period/home-away/type/result filters; sample suppression and SVG/CSV export. Individual scatter is capped at 2,000 and discloses truncation; aggregate modes use all matching shots.
- League analytics: selectable supported axes, minutes-sized bubbles, qualified-cohort histogram and Pearson correlation. Scatter shows up to 100 and discloses its selection; histogram/correlation use the full qualified imported cohort.
- Games: results, imported box-score rows, available play-by-play and links to game shots.
- Settings: real coverage and sync history, formula descriptions and recent profiles. All public reads work without an account.

## Tests and builds

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest -q
cd ../frontend
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

E2E tests require a migrated and seeded local database. For fully offline tests, use the synthetic fixture; they do not depend on provider connectivity. Playwright starts the API and Vite servers. Backend unit tests isolate all writes in temporary databases. CI validates PostgreSQL migrations, fixture ingestion, shot aggregation, missing-value handling, and Redis cache invalidation. Browser tests use SQLite without fetching provider data.

## Architecture and deployment

See [architecture](docs/ARCHITECTURE.md), [import contract](docs/IMPORTS.md), [metric definitions](docs/STATISTICS.md), and [deployment notes](docs/DEPLOYMENT.md). The requested API routes are implemented; endpoint names and parameter contracts are documented at `/docs`. PostgreSQL has the normalized entity, observation, advanced, shot, event, lineup, history, draft, award and synchronization tables. Core analytics have no dependency on a future ML service.
