# Architecture and schema decision

This design was established before implementation. React + TypeScript + Vite uses React Router for shareable pages and TanStack Query for database-backed requests. Tailwind and small accessible Radix/shadcn-style primitives support the interface. ECharts supplies analytical plots; SVG supplies the court. FastAPI never calls a provider during a page request. SQLAlchemy targets PostgreSQL in deployment and SQLite for local development/tests. Alembic owns schema creation. Redis is optional, with bounded in-process read-cache fallback.

## Relational model

NBA string identifiers are canonical for players, teams and games; leading zeroes on game IDs are preserved. A provider ID mapping table supports future providers. Franchises group historical team identities. Seasons have explicit regular-season/playoff type on statistical rows. Player/team season rows are unique by entity, season, and season type. Trade splits are separate team-season rows; whole-season aggregate rows use team_id=null and an explicit scope key to avoid nullable uniqueness traps. Queries select only whole-season aggregates for league leaderboards.

Games reference home/away teams and season. Player/team game totals reference games. Shot attempts are unique by provider, game and event, with indexed player/season, team/season and game access. Source x/y coordinates are preserved; the half-court display uses x + 250 and 417.5 - y in source units. Heaves beyond the half-court are retained but explicitly excluded from half-court display counts. Paint width is 160 units, free throw line 137.5 units from basket, rim 52.5 units from baseline, three-point radius 237.5, corner offset 220, and restricted radius 40.

Additional normalized tables cover player/team advanced statistics, play-by-play, lineups and lineup statistics, player team history, draft, awards, and synchronization history. All child records have foreign keys. Numerical observations are nullable; identity and uniqueness fields are required. Count and coordinate constraints reject invalid data. Appropriate indexes support filtering. Future materialized aggregates should be added only after measuring PostgreSQL query plans on realistic volumes.

## Ingestion boundary

Canonical CSV/SQLite import is schema-driven, allowlisted, transactional and repeatable. Imports validate every row, resolve foreign keys, upsert natural keys, and rollback the batch on error. Full synchronization replaces only an explicitly selected provider/season scope; incremental sync upserts without deleting other seasons. No arbitrary SQL or table names are accepted. Provider calls use a reusable timeout/retry/throttle wrapper. Multi-table historical imports follow parent-first order. Sync and API processes can run separately on AWS ECS with RDS/ElastiCache later.

## Calculations and provenance

Store counting totals, calculate ratios from summed numerators/denominators, preserve missing values. Comparisons disclose per-game/per-36/per-100/totals or league-relative units and return null without required denominators. Percentiles use the qualified imported cohort only. League-relative analysis is unavailable without a complete eligible league cohort. ML export should split by event date and version source snapshots; model training/inference remain outside core API.

## Operational model

Public reads require no account. Favorites, recent players, saved comparisons, theme, and season live in local storage behind a preference adapter. API pages are capped; shot aggregates execute in SQL and never ship millions of points. TTL caching is invalidated by database sync revision. Docker Compose supplies PostgreSQL, Redis, API and static frontend. Health checks, non-root application images, environment configuration and CI support deployment. Public ingress, TLS, backups and credentials belong to the hosting environment.
