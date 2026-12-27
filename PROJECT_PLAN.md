# Implementation plan

The repository began empty. Work is organized into the five requested sessions. Each session is a coherent milestone; commit counts are targets, never a reason to create artificial commits. Progress and verification are recorded in HANDOFF.md.

## 1. Foundation and data infrastructure

- [x] Inspect provider documentation and record limitations in DATA_SOURCES.md.
- [x] Establish the relational model in docs/ARCHITECTURE.md before implementation.
- [x] Initialize FastAPI, SQLAlchemy, Alembic and Vite React TypeScript; configure PostgreSQL/Redis containers.
- [x] Add validated, transactional, idempotent canonical CSV/SQLite imports with streaming readers.
- [x] Add explicit NBA API synchronization commands with timeouts, retries, throttling, and sync history.
- [x] Validate formulas, identifiers, nulls, duplicates, and shot coordinates.
- [ ] Run PostgreSQL/Redis/container integration locally; Docker is absent in the initial environment.
- [ ] Add version-specific mappings for actual downloaded Kaggle exports and bulk throughput benchmarks.

## 2. Core website and player analytics

- [x] Navigation, persistent season, global search, theme, responsive layout.
- [x] Dashboard, paginated player search, profile, career chart and available game logs.
- [x] Reusable ECharts wrapper with SVG export, fullscreen, tooltips and empty states.
- [ ] Dashboard customization, favorite teams, complete player biographies and opponent/home-away/win-loss profile splits.
- [ ] Rolling averages UI, upcoming schedule ingestion and trend-based player discovery.

## 3. Comparisons and team analytics

- [x] Team directory, profile, roster, statistics, player and team comparison.
- [x] URL-addressable selections, normalization, saved comparisons.
- [x] Cross-season season/career comparisons with explicit availability and denominator reporting, percentile radar and career overlays.
- [ ] Peak-season, age/experience alignment, custom-date and league-relative modes.
- [ ] Historical franchise identities, head-to-head/common-opponent summaries, lineup and roster-composition comparisons.

## 4. Shot charts and advanced analytics

- [x] Shot scatter, SQL aggregation, hexbin, zones, density and consistent court geometry.
- [x] League scatter, distributions, pairwise correlation, custom leaderboard, games.
- [x] Coverage indicators and insufficient-sample suppression.
- [ ] Side-by-side shot charts with shared volume scale, validated league-zone baselines, clutch filtering.
- [ ] PBP/tracking/lineup providers, scoring progression/runs/lead changes, box plots, correlation matrix and draft/position cohort tools.

## 5. Verification and deployment preparation

- [x] API, ingestion, formula, SQLite migration, frontend and desktop/mobile end-to-end tests.
- [x] Bounded queries, caching, health checks, CI definition and production container configuration.
- [x] README, deployment instructions, statistical definitions and session handoff.
- [ ] Execute hosted CI and containers; verify PostgreSQL aggregates, Redis integration and production builds in Docker.
- [ ] Realistic historical-volume/load tests, query-plan tuning, lazy route loading, full accessibility audit and public deployment.

## Session status

One initial development session produced an end-to-end release spanning all five milestone areas. Eight functional commits record that work; the original target of five independent sessions and 40–50 total commits has not been reached. The unchecked items are real remaining specification work, not implied to be complete. Continue them in subsequent independent sessions without artificially splitting commits.

## Acceptance and boundaries

Use database-backed API responses throughout. Never simulate real statistics, coordinates, schedules, or achievements. A small explicitly synthetic fixture is available only through an opt-in command for local testing. An empty installation must be usable and explain how to import data. No external provider calls occur in web request handlers. Unimplemented data feeds and analyses must be identified in the handoff rather than described as complete.
