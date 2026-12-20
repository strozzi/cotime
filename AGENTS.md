# AGENTS.md
Project: **ArbeitsZeit** (Source of truth for v1 scope & German legal rules: `docs/architecture/01_FEATURE_SET_AND_ROADMAP.md`).

## Layout
- `apps/web` — Decoupled Frontend PWA (React / Vite / local Tailwind CSS, self-hosted fonts, **zero external sources**, locked Fresh Botanical design system, containerized via `apps/web/Dockerfile`).
- `apps/api` — Decoupled **.NET 9** Backend API (ASP.NET Core Web API + `Npgsql` / EF Core 9 + native **OpenAPI 3.1** `/openapi/v1.json` + pure `ArbeitsZeit.Compliance` domain library; to be scaffolded in `BE-002`).
- `database/` — Canonical PostgreSQL 16+ creation script (`001_create_schema.sql`), NRW dev seed (`002_seed_nrw_dev.sql`), RLS app login init (`003_create_app_login.sh`), and RLS/immutability verification (`verify_rls_and_immutability.sql`).
- `deploy/` — Production VPS Caddyfile (TLS 1.3) and OrbStack/VPS deployment guide (`deploy/README.md`).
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
- [ ] **Separate PostgreSQL DB for Keycloak (`BE-006`):** Provision a dedicated `keycloak` database (and role) inside the Postgres container so Keycloak tables stay strictly separated from the RLS-enforced `arbeitszeit` database.
- [ ] **Demo Employees / Shifts / Leave Seed (`BE-006` / `DB-004`):** `database/002_seed_nrw_dev.sql` currently seeds only the practice (`Praxis am Lindenpark`), 5 employee types, 4 shift templates, and 26 NRW holiday entries (2026–2027). Add demo employees linked via `external_auth_sub`, sample shifts, and leave requests once Keycloak dev test users exist.
- [ ] **EF Core 9 Schema Mapping Strategy (`BE-002`):** Canonical schema ownership lives in `database/001_create_schema.sql`. Map EF Core 9 entities explicitly to the existing `snake_case` tables/columns/views — do **not** let EF Core drop/overwrite RLS policies or triggers.
- [ ] **Strict OpenAPI 3.1 Pipeline (`BE-002` / `FE-002`):** Export `/openapi/v1.json` from `.NET 9` (`Microsoft.AspNetCore.OpenApi`) and generate typed frontend clients via `openapi-typescript` + `openapi-fetch`.
- [ ] **Zero External Sources in Frontend (`FE-001`):** Audit `apps/web/` to ensure Tailwind CSS is compiled locally and `Plus Jakarta Sans` is self-hosted via `@fontsource/plus-jakarta-sans` (no external CDNs, Google Fonts, scripts, or trackers).
- [ ] **Backend Docker & Reverse Proxy Wiring (`BE-007`):** Uncomment and wire `api` (and `keycloak`) in `docker-compose.yml`, `docker-compose.prod.yml`, and `deploy/Caddyfile` (`/api/*` → `api:5000`).
- [ ] **Production VPS Hardening & Backups (`INFRA-002`, `INFRA-003`, `INFRA-004`):** Provision German/EU Ubuntu 24.04 VPS, configure daily encrypted `pg_dump` backups to EU storage, and add GitHub Actions CI running build + Docker + `verify_rls_and_immutability.sql`.



