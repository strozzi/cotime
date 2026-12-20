# INFRA-001 — Local Docker Compose Stack (OrbStack / Docker + Postgres 16 + Web)

**Section:** `infra`
**Primary Artifacts:** `docker-compose.yml`, `apps/web/Dockerfile`, `apps/web/nginx.conf`, `database/003_create_app_login.sh`

## Goal
Provide a 1-command local development environment via Docker Compose (OrbStack on macOS / Docker Engine on Linux) running PostgreSQL 16 with auto-initialized schema, NRW dev seed, non-superuser RLS login role, and the containerized Frontend PWA.

## Tasks
- [x] Create multi-stage `apps/web/Dockerfile` (Node 22 + pnpm build → unprivileged Nginx 1.27 on port `8080`).
- [x] Create `docker-compose.yml` with `postgres:16-alpine` + `web` on private `arbeitszeit_internal` bridge network.
- [x] Auto-mount `001_create_schema.sql`, `002_seed_nrw_dev.sql`, and `003_create_app_login.sh` in `/docker-entrypoint-initdb.d/`.
- [x] Verify `docker compose up -d --build` builds `arbeitszeit-web:local`, starts healthy Postgres 16, and passes `database/verify_rls_and_immutability.sql`.
- [x] Verify local macOS startup on OrbStack (`http://localhost:8080` & `localhost:5432`).

## Acceptance Criteria
- [x] `docker compose up -d --build` brings up both `postgres` (healthy) and `web` (healthy) cleanly.
- [x] `http://localhost:8080/healthz` returns `200 ok`.
- [x] `database/verify_rls_and_immutability.sql` prints `PASS` against the running Postgres container.
