# Implementation plan

The repository began empty. Work is organized into the five requested sessions. Each session is a coherent milestone; commit counts are targets, never a reason to create artificial commits. Progress and verification are recorded in HANDOFF.md.

## 1. Foundation and data infrastructure
- [x] Inspect provider documentation and record limitations in DATA_SOURCES.md.
- [x] Establish the relational model in docs/ARCHITECTURE.md before implementation.
- [ ] Initialize FastAPI, SQLAlchemy, Alembic, PostgreSQL, Redis, and Vite React TypeScript.
- [ ] Add validated, transactional, idempotent canonical CSV/SQLite imports.
- [ ] Add explicit NBA API synchronization commands with timeouts, retries, throttling, and sync history.
- [ ] Validate formulas, identifiers, nulls, duplicates, and shot coordinates.

## 2. Core website and player analytics
- [ ] Navigation, persistent season, global search, theme, responsive layout.
- [ ] Dashboard, paginated player search, profile, career chart and game logs.
- [ ] Reusable ECharts wrapper with export and empty states.

## 3. Comparisons and team analytics
- [ ] Team directory, profile, roster, statistics, player and team comparison.
- [ ] URL-addressable selections, normalization, saved comparisons.
- [ ] Cross-season comparisons with explicit availability and denominator reporting.

## 4. Shot charts and advanced analytics
- [ ] Shot scatter, aggregation, hexbin, zones, density and consistent court geometry.
- [ ] League scatter, distributions, correlations, custom leaderboard, games.
- [ ] Coverage indicators and insufficient-sample suppression.

## 5. Verification and deployment preparation
- [ ] API, ingestion, formula, migration, frontend and end-to-end tests.
- [ ] Bounded queries, caching, health checks, CI and production containers.
- [ ] README, deployment, statistical definitions and final handoff.

## Acceptance and boundaries
Use database-backed API responses throughout. Never simulate real statistics, coordinates, schedules, or achievements. A small explicitly synthetic fixture is available only through an opt-in command for local testing. An empty installation must be usable and explain how to import data. No external provider calls occur in web request handlers. Unimplemented data feeds and analyses must be identified in the handoff rather than described as complete.
