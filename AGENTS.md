# AGENTS.md
Project: **ArbeitsZeit** (Source of truth for v1 scope & German legal rules: `docs/architecture/01_FEATURE_SET_AND_ROADMAP.md`).

## Layout
- `apps/web` — Decoupled Frontend PWA (React / Vite / local Tailwind CSS, self-hosted fonts, **zero external sources**, locked Fresh Botanical design system, containerized via `apps/web/Dockerfile`).
- `apps/api` — Decoupled **.NET 9** Backend API (ASP.NET Core Web API + `Npgsql` / EF Core 9 + native **OpenAPI 3.1** `/openapi/v1.json` + pure `ArbeitsZeit.Compliance` domain library; to be scaffolded in `BE-002`).
- `database/` — Canonical PostgreSQL 16+ creation script (`001_create_schema.sql`), NRW dev seed (`002_seed_nrw_dev.sql`), RLS app login init (`003_create_app_login.sh`), and RLS/immutability verification (`verify_rls_and_immutability.sql`).
- `deploy/` — Production VPS Caddyfile (TLS 1.3 for `APP_DOMAIN` & `AUTH_DOMAIN`), self-contained Raspberry Pi / Dockge home-LAN stack (`deploy/dockge/compose.yaml`), Ubuntu 24.04 hardening script (`deploy/vps-init.sh`), encrypted backup & restore drill (`deploy/backup-postgres.sh`, `deploy/restore-drill.sh`), and deployment guide (`deploy/README.md`).
- `.github/workflows/` — CI (`ci.yml`: `.NET 9` tests, PostgreSQL 16 RLS check, web build, Docker builds) and Release/VPS deploy (`release.yml`: multi-arch `linux/amd64,linux/arm64` GHCR images for `web`, `api`, `postgres`, `keycloak` + SSH deploy).
- `docker-compose.yml` & `docker-compose.prod.yml` — Local Docker/OrbStack development stack and dedicated VPS production override.
- `docs/architecture/` — v1 Feature Set, UI Blueprint, Database & OpenAPI 3.1 Contract, Tech Stack/Auth Options, HTML5 & PWA Plan.
- `docs/design/` — Locked Fresh Botanical Clinical-Spa tokens, design system, mockups, and visual dossier.
- `tickets/` — Strictly divided by section (`tickets/database/`, `tickets/frontend/`, `tickets/backend/`, `tickets/infra/`; more sections may be added later). Each section uses `backlog/` → `in-progress/` → `done/`. One ticket per PR.

## Commands
- Local Docker stack (OrbStack / Docker): `docker compose up -d --build` (Web: `http://localhost:8080`, Postgres: `localhost:5432`).
- Production VPS stack: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`.
- Frontend workspace: `pnpm install`, `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm typecheck` (via turbo).
- Database scripts: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/001_create_schema.sql` (and `002_seed_nrw_dev.sql`, `verify_rls_and_immutability.sql`).

## Rules
- TypeScript strict. No `any`.
- **Zero external sources in frontend code:** Tailwind CSS is compiled locally via PostCSS/Vite and fonts (`Plus Jakarta Sans`) are self-hosted via `@fontsource/plus-jakarta-sans` — never load external CDNs, Google Fonts, scripts, or trackers.
- Every business table has `practice_id UUID NOT NULL` with leading-`practice_id` indexes, composite tenant foreign keys, and PostgreSQL Row-Level Security (RLS) enforced via `app.current_practice_id`.
- Store UTC (`TIMESTAMPTZ`); convert to `Europe/Berlin` only at display/grouping.
- German legal compliance rules (`ArbZG`, `JArbSchG`, `BUrIG`, NRW/16 Bundesländer holidays) live as pure, unit-tested domain functions in the `.NET 9` backend compliance library (`ArbeitsZeit.Compliance`).
- Never store medical diagnoses (`eau_absences`: dates & status only).
- Manual HR/schedule edits and approvals require a reason and write an immutable `audit_logs` row (DB trigger + revoked `UPDATE`/`DELETE`).
- Never commit secrets; use `.env` (see `.env.example`).
- Keep changes atomic; update ticket acceptance checkboxes.
- Always keep this `AGENTS.md` file updated whenever project architecture, scope, design tokens, or workflow decisions change.

## User Local Workspace & Sync
- User's local macOS repository folder: `/Users/jerry/DEV/github/arbeitszeit` (remote repo: `strozzi/cotime`).
- When giving local pull/open commands for macOS, always target `/Users/jerry/DEV/github/arbeitszeit`.

## Approved Design & v1 Architecture (see `docs/architecture/01–05` & `docs/design/`)
- **Locked Design System:** Fresh Botanical Clinical-Spa (`docs/design/tokens.json`, `docs/design/DESIGN_SYSTEM.md`, `docs/design/ArbeitsZeit_Visual_Dossier.html`) — Porcelain `#F7F9F7`, Pure White `#FFFFFF`, Eucalyptus Sage `#3A6B5C` / `#E8F2EE`, Warm Peach `#E8927C` / `#FDEEE8`, Pine Charcoal `#1F2D28`, everyday German (`de-DE`), mobile-first PWA.
- **Approved v1 Scope:** Core employee management (**A1–A4**: Mitarbeiterakte, NRW weekly schedule, configurable vacation, DSGVO-safe eAU) + Multi-Tenant PostgreSQL RLS & DSGVO foundation (**D1–D4**). Live Clock-In/Out (**C1**) and **B1–B6 / C2–C3** are recorded for future versions.
- **Default Bundesland:** Nordrhein-Westfalen (`NW` / NRW, 11 statutory holidays).
- **Locked Target Architecture:** Decoupled Frontend PWA (`apps/web`, local Tailwind, zero external sources) ↔ **.NET 9** Backend API (`apps/api`, `Npgsql`/EF Core 9) communicating exclusively over **HTTPS + OpenAPI 3.1** (`/openapi/v1.json` + generated TS client), with **Keycloak** (self-hosted EU Docker container, OAuth 2.1/OIDC, Passkeys + 2FA) and **PostgreSQL 16+ Row-Level Security (RLS)**. Local dev via Docker/OrbStack; production on a dedicated German/EU VPS.

## Open Points & Next Steps (TODOs)
- [x] **Separate PostgreSQL DB for Keycloak (`BE-006`):** Provisioned dedicated `keycloak` database + `keycloak_svc` role (`database/000_create_keycloak_db.sh`); `arbeitszeit_svc` has zero access.
- [x] **Demo Employees / Shifts / Leave Seed (`BE-006`):** Added idempotent `database/004_seed_demo_employees_dev.sql` linking 3 demo employees (`anna.becker`, `laura.meier`, `sophie.schulz`) via `external_auth_sub`.
- [x] **EF Core 9 Schema Mapping Strategy (`BE-002`):** Mapped EF Core 9 explicitly to canonical `snake_case` tables/columns/views in `database/001_create_schema.sql` without overwriting RLS policies or triggers.
- [ ] **Strict OpenAPI 3.1 Pipeline (`FE-002`):** `/openapi/v1.json` is live in `.NET 9` (`BE-002`); next step is generating typed frontend clients via `openapi-typescript` + `openapi-fetch`.
- [x] **Zero External Sources in Frontend (`FE-001`):** Removed Google Fonts links, self-hosted `Plus Jakarta Sans` via `@fontsource/plus-jakarta-sans`, verified local Tailwind CSS, and added Workbox PWA (`NetworkOnly` for `/api/*`).
- [x] **Backend Docker & Reverse Proxy Wiring (`BE-007`):** Containerized `apps/api` (`Dockerfile`), wired `api` + `keycloak` in `docker-compose.yml` / `docker-compose.prod.yml`, and enabled `/api/*` → `api:5000` in `deploy/Caddyfile`.
- [x] **Production VPS Hardening, Encrypted Backups & CI/CD (`INFRA-002`, `INFRA-003`, `INFRA-004`):** Wired TLS 1.3 Caddyfile (`APP_DOMAIN` + `AUTH_DOMAIN`), added Ubuntu 24.04 `deploy/vps-init.sh`, verified encrypted backup & restore drill (`deploy/backup-postgres.sh`, `deploy/restore-drill.sh`), and added GitHub Actions CI/CD (`.github/workflows/ci.yml`, `release.yml`). *(Remaining manual step when ready to go live: run `vps-init.sh` on a German/EU VPS & point DNS records.)*



