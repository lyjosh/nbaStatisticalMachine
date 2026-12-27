# Session handoff — 2026-12-26

## Follow-up: minimal color and typography refresh

The subsequent header refinement adds a soft teal background and matching divider to the top search/season bar, with coordinated teal icons and a deeper teal equivalent in dark mode. The season selector uses a transparent background so it blends with the header. Verified with a production build and desktop/mobile visual checks. Commit: `style: tint the top header with subtle teal`.

The user's visual refinement adds restrained blue, teal, amber and violet accents to summary cards, a deep-teal shot-chart feature, subtle tinted surfaces and clearer active navigation. Interface text, table values, labels and controls are larger; muted text and chart labels have stronger contrast. The system font stack favors Segoe UI, and dark-mode accents adapt to the background. Mobile descriptions wrap instead of truncating.

Modified `frontend/src/styles.css` and refreshed the desktop/mobile dashboard previews. The production build and all four desktop/mobile Playwright checks pass; additional visual review covered both themes and confirmed no horizontal page overflow at 390 px. This follow-up changes presentation only. Commit: `style: add restrained color and readable typography`.

## Status and scope

An empty repository now contains a working initial full-stack release named **CourtVision**. It spans the five milestone areas, but the full requested platform is **not finished**. This is one development session, with eight meaningful commits rather than an artificial 40–50-commit history. The remaining independent sessions should complete the unchecked requirements in PROJECT_PLAN.md.

The application is running locally at **http://127.0.0.1:5173**, with FastAPI documentation at **http://127.0.0.1:8000/docs**. Processes are launched hidden using `scripts/dev.ps1 -NoBrowser`; logs and process IDs are under ignored `.tools`. Use `scripts/stop.ps1` to stop only those recorded processes. Git commits are local; nothing has been pushed or deployed publicly.

## Completed behavior

- Source investigation and schema/implementation plan were written and committed before code.
- Python API, SQLAlchemy models, two Alembic migrations, SQLite local setup, PostgreSQL/Redis configuration and explicit data jobs.
- Streamed canonical CSV/SQLite imports, provider attribution, primary-key upserts, transaction rollback, source validation, missing-value handling, failed-run history, bounded retries and serialized provider requests.
- Actual NBA season totals and games; optional advanced/bio, per-player shots and game-log synchronization. All web requests read the database, never providers.
- Dashboard, global search, player explorer, custom leaderboards, profiles with career charts/advanced metrics/percentile bars, team directory/profile/roster, games and available box scores/PBP.
- Player/team season and imported-career comparisons, up to five selections, per-game/per-36/per-100/totals, grouped bars, shooting and qualified-cohort percentile radars, career overlays, URL selections and local saves.
- SVG basketball court, made/miss scatter, SQL hexbin and grid aggregation, density, zone FG%, frequency and points/shot; filters, tooltips/inspector, sample-size suppression and SVG/CSV export.
- League scatter with supported axes, observed-minute bubble size, histogram, Pearson correlation and explicit truncated-scatter disclosure.
- Collapsible/mobile navigation, light/dark theme, persistent season, favorite players, recent profiles, configurable columns, loading/empty/error states and local preferences.
- Backend/component/browser tests, CI definition, non-root container configurations, local launchers and complete initial setup/data/methodology documentation.

## Commit summaries

| Commit                                                       | Change                                                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `80b4e09`                                                    | Source audit, relational design and five-session plan before implementation.                             |
| `00672e4`                                                    | Dependency lock, SQLAlchemy schema, configuration and explicit versioned migrations/constraints.         |
| `3963a53`                                                    | Validated, streaming canonical imports, opt-in synthetic fixture, NBA base and enrichment jobs.          |
| `1578939`                                                    | Database-backed API, calculations, revision-aware cache and initial backend tests.                       |
| `2933b63`                                                    | Preserve missing shooting observations in league aggregation, with regression coverage.                  |
| `af3a69a`                                                    | Responsive React analytics workspace, chart/court components and frontend/browser tests.                 |
| `4ce915d`                                                    | Compose services, API container, CI and Windows launch/stop scripts.                                     |
| `docs: record verified release coverage and session handoff` | Final README, source coverage, progress, deployment/import/metric documentation and browser screenshots. |

## Files and architectural components

- `backend/app/models.py`, `db.py`, `config.py`: normalized model, persistence and configuration.
- `backend/migrations/versions/0001_initial.py`, `0002_total_constraints.py`: frozen schema and totals validation.
- `backend/app/ingest.py`, `nba_extra.py`, `fixture.py`: reusable ETL, source adapters and isolated development data.
- `backend/app/main.py`, `stats.py`, `cache.py`: public read API, centralized calculations and bounded caching.
- `backend/tests/`: 35 isolated tests of formulas, imports, API behavior, cache/CORS, null aggregation, court clipping and migrations.
- `frontend/src/App.tsx`, `pages/`, `components/`, `lib.ts`: navigation, pages, charts/court, reusable primitives, API hooks and local preference adapter.
- `frontend/e2e/`, `src/components/Shared.test.tsx`: desktop/mobile and component tests.
- `compose.yaml`, Dockerfiles, Nginx configuration, `.env.example`, `.github/workflows/ci.yml`, `scripts/`: local/deployment preparation.
- `README.md`, `PROJECT_PLAN.md`, `DATA_SOURCES.md`, `docs/*`: setup, milestones, data limitations, schema, imports, formulas and deployment notes.

## Database schema and local contents

Migration `0001` adds players, teams, franchises, seasons, games, player/team game and season totals, advanced stats, shots, PBP events, lineups/members/statistics, player team history, draft records, awards, provider ID mapping and sync history. Observation tables use natural/composite keys; children reference canonical entities. Shots index player/season, team/season and season/zone. Source coordinate checks preserve actual full-court locations. Game IDs are strings with leading zeroes intact.

Migration `0002` adds named nonnegative and makes<=attempts constraints for all four totals tables. SQLite migration may report that an older unnamed games>=0 check was omitted during table recreation; the new named equivalent preserves the validation. Migrations upgrade/downgrade successfully in an isolated SQLite test. PostgreSQL DDL and fixture ingestion are configured in CI but have not run locally.

The untracked `backend/nba.db` contains real 2022–23 through 2024–25 observations: **771 players, 1,680 player-season rows, 30 teams, 90 team-season rows, 3,685 games, 569 player advanced rows, 30 team advanced rows, 1,258 Curry shots and 70 Curry game logs**. `backend/fixture.db` contains synthetic fixtures for offline verification. Neither database is committed. Fresh clones must migrate and import their own approved data.

## API routes added

All paths below are prefixed `/api`:

- `/health`, `/metadata/data-coverage`
- `/players`, `/players/compare`, `/players/{id}`, `/players/{id}/stats`, `/players/{id}/game-logs`, `/players/{id}/shots`
- `/teams`, `/teams/compare`, `/teams/{id}`, `/teams/{id}/stats`, `/teams/{id}/shots`
- `/games`, `/games/{id}`, `/games/{id}/play-by-play`
- `/league/leaders`, `/league/trends`, `/league/distributions`, `/analytics/correlation`
- `/shots`, `/shots/aggregate`

Compare endpoints accept repeated `selections=id:season` parameters. API pagination uses `page` and `page_size`. Rate/table filters, sample thresholds and shot filters are documented at `/docs`; `/openapi.json` is generated automatically. Missing records return standardized 404 errors; validation errors are 422; database failures return a standardized 503. The frontend uses `selection` in its URL and maps that to the API's repeated `selections` parameter.

## Verification results

- Backend: **35 passed** with pytest. Isolated database fixtures; no live provider requests in tests.
- Frontend: **3 passed** with Vitest/Testing Library.
- E2E: **4 passed**, desktop Chromium and mobile Chromium, against real observations; also **4 passed** against the separate synthetic database to verify offline CI behavior. Checks cover filters, favorites, saved comparisons, chart rendering, empty states, navigation, theme, console errors and horizontal overflow.
- TypeScript and Vite production build: passed. ECharts uses modular imports and SVG rendering. The chart chunk is approximately 562 KB uncompressed / 189 KB gzip and still triggers Vite's chunk warning; lazy loading remains future optimization.
- Real provider imports: completed for three base seasons, 2024–25 advanced/bio enrichment and Curry shots/logs. Five ambiguous 2024–25 games are skipped without inferred metadata.
- Native launchers: API health returned `ok`; frontend HTTP returned 200.
- Docker/PostgreSQL/Redis runtime: **not executed locally**, because Docker is unavailable. Hosted CI has not been run from this session.
- One upstream Starlette warning recommends `httpx2` for its future TestClient integration. Current pinned `httpx` tests pass; this is not an application failure.

## Known limitations and remaining work

1. The five independent working sessions and full original feature list are unfinished. PROJECT_PLAN.md tracks the outstanding work explicitly.
2. No PBP/tracking/lineup ingestion, complete awards/draft feeds, automatic provider ID reconciliation, version-specific Kaggle mapping or historical franchise renaming. These tables can receive canonical imports; empty pages report unavailable data.
3. The five ambiguous neutral-site/home-away games need verified supplemental metadata. Do not guess; total season statistics remain independent of the partial game set.
4. Current shots/logs cover Curry only; other selections correctly show unavailable data. No estimated coordinates or fabricated league baselines. Clutch and side-by-side shot comparison are not implemented. Zone views are bars rather than spatial court-zone polygons.
5. Peak, age/experience-aligned, custom-date and league-relative comparison modes remain unimplemented. Team head-to-head, common opponents, lineup effectiveness, detailed splits, automatic trending, upcoming schedules and scoring-run/lead-change analyses remain.
6. Correlation matrix, box plots, draft/position analysis, rolling-average UI and the complete range of chart exports/interactions are unfinished. CSV export is explicitly current-page/visible-data, not a hidden full-database download. Raw shooting radar and percentile radar disclose units/cohorts.
7. Player position/birthdate/debut fields require further bio ingestion; league bio stats supply only available height/weight/draft data. Historical names use the current NBA static team catalog until franchise-season identity enrichment is implemented.
8. Favorite teams and full dashboard customization remain; current storage supports favorite players, recent profiles, theme/season/sidebar, saved comparisons and table columns.
9. Import readers stream, but per-row validation/upserts need bulk optimization and realistic million-shot benchmarks. PostgreSQL aggregation/Redis behavior and real-volume query plans must be tested. No materialized views were added without profiling evidence.
10. Public hosting/TLS/backup automation and final accessibility/load audits are not configured. Provider redistribution rights must be resolved for actual deployment. No source dataset or photograph is bundled in Git.

## Start the next independent session

1. Read this handoff, PROJECT_PLAN.md and DATA_SOURCES.md. Inspect `git status` before changing anything; keep the local NBA databases intact.
2. Open the running app, or run `scripts/dev.ps1 -NoBrowser` after stopping prior recorded processes. Standard cross-platform setup is in README.md. This workspace's portable npm CLI is under `.tools/package/bin/npm-cli.js` because global npm is unavailable.
3. First validate Docker/PostgreSQL/Redis on a machine with Docker, execute CI, and verify `0002` constraints/shot aggregation under PostgreSQL. Use synthetic fixtures for repeatable tests and explicit imports for real observations.
4. Complete the next unchecked vertical feature rather than adding mock statistics: verified neutral-site metadata, richer player profiles/rolling averages, or side-by-side shot comparison with shared scales are well-defined next tasks.
5. Extend regression tests for each real behavior, make logically scoped functional commits and update this handoff with individual commit summaries, schema/API changes, results and remaining limitations.
