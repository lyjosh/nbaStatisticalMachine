# Deployment preparation

The Compose stack is the local production-style deployment: PostgreSQL, bounded Redis cache, non-root API and non-root Nginx static frontend. It has not been launched in the initial environment because Docker is unavailable. Review the CI results on your hosted repository before relying on PostgreSQL/container behavior.

1. Install Docker and copy `.env.example` to `.env`; set a unique database password. Compose interpolation in DATABASE_URL requires URL-safe credentials or an explicitly encoded URL.
2. Run `docker compose up --build -d`; inspect health and migration logs with `docker compose ps` and `docker compose logs api`.
3. Import only approved sources using `docker compose exec api python -m app.ingest ...`. This separate command is the ETL job boundary. Refresh jobs can run on an external scheduler; none is silently registered.
4. Snapshot the database before migrations or bulk corrections. Keep backups outside the application volume; test restores.
5. Front the web service with HTTPS ingress, apply network controls and configure an origin-specific CORS value. Local Compose binds published ports to loopback. Do not expose PostgreSQL or Redis publicly.
6. For AWS, use ECS tasks for web/API, RDS PostgreSQL, ElastiCache Redis, Secrets Manager for configuration, and an independent scheduled ETL task. Run Alembic as a single release job before scaling API replicas. The current local container entry point runs migrations itself; override that command when scaling.

Health: `/api/health` checks the database. OpenAPI: `/openapi.json`; interactive docs: `/docs`. Successful sync revisions invalidate read caches; fallback cache holds at most 64 responses under 1 MB, with 60-second default TTL. Redis is optional and failure falls back to process memory.

API requests are read-only and publicly usable. Account features are local storage only. Before public deployment, complete provider redistribution review, load tests with representative volumes, dependency/image review, centralized logging, alerts, backup policies, and real PostgreSQL query-plan profiling. This is deployment preparation, not a claim that public hosting is configured.
