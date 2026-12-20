# ArbeitsZeit — Ticket Board

Tickets are **strictly divided by architectural section** (`database/`, `frontend/`, `backend/`). Additional sections (e.g., `infra/` or `devops/`) can be added later as top-level folders following the exact same lifecycle.

## Folder Structure & Workflow

```text
tickets/
├── database/   (DB-001 .. DB-NNN)     PostgreSQL schema, RLS, seeds, views & DB verification
├── frontend/   (FE-001 .. FE-NNN)     Decoupled PWA UI, Fresh Botanical tokens & OpenAPI client
├── backend/    (BE-001 .. BE-NNN)     API contract, compliance engine & auth (stack under review)
└── infra/      (INFRA-001 .. NNN)     Docker Compose (local OrbStack) & dedicated VPS production
```

Each section has three status lanes:
- `backlog/` → `in-progress/` → `done/`
- **Rule:** One ticket per PR. Update acceptance checkboxes before moving a ticket to `done/`.

## Current Backlog Overview (v1 Scope: A1–A4 + D1–D4)

### Database (`tickets/database/`)
- **DB-001** *(Done)* — Core PostgreSQL 16+ schema, constraints & UTC/tenant conventions
- **DB-002** *(Done)* — Multi-tenant Row-Level Security (RLS) & least-privilege `arbeitszeit_app` role
- **DB-003** *(Done)* — Immutable `audit_logs` & DSGVO Art. 15/17 (`gdpr_requests`) support
- **DB-004** *(Done)* — NRW 11 statutory holidays, default employee types & shift templates seed
- **DB-005** *(Done)* — `v_employee_leave_balance` view & automated RLS/immutability verification suite

### Frontend (`tickets/frontend/`)
- **FE-001** *(Done)* — PWA shell, self-hosted `Plus Jakarta Sans` & locked Fresh Botanical tokens
- **FE-002** — OpenAPI 3.1 typed client generation & session/practice-picker login (`V1-01`)
- **FE-003** — A1 Digitale Mitarbeiterakte: Team directory & employee editor (`V1-03`)
- **FE-004** — A2 Weekly Practice Schedule & NRW holiday banner (`V1-04`)
- **FE-005** — A3 Vacation balance ring, NRW calendar & manager approval/config (`V1-02`, `V1-05`, `V1-06`)
- **FE-006** — A4 DSGVO-safe eAU reporting (`V1-07`) & D3 Datenschutz/Audit center (`V1-08`)

### Backend (`tickets/backend/`) — *.NET 9 + OpenAPI 3.1 + Keycloak*
- **Implementation Prompts:** [`tickets/backend/PROMPTS.md`](./backend/PROMPTS.md) (copy-pasteable prompts in recommended order)
- **BE-001** *(Done)* — Backend technology stack & OAuth 2.1 / OIDC authentication sign-off
- **BE-002** *(Done)* — `.NET 9` solution scaffold, OpenAPI 3.1 contract & PostgreSQL RLS middleware
- **BE-003** *(Done)* — Pure German Compliance Engine (`ArbeitsZeit.Compliance`: `ArbZG` §3–§5, `JArbSchG`, `BUrIG`, NRW holidays)
- **BE-004** *(Done)* — v1 Core REST APIs (Employees A1, Schedules A2, Vacation A3, eAU A4)
- **BE-005** *(Done)* — DSGVO Self-Service APIs (AVV PDF, Art. 15 export, Art. 17 erasure, Audit Log)
- **BE-006** *(Done)* — Keycloak EU container, realm export & isolated `keycloak` database + demo seed
- **BE-007** *(Done)* — `apps/api` Dockerfile, Docker Compose wiring & Caddy `/api/*` routing

### Infrastructure & Deployment (`tickets/infra/`)
- **INFRA-001** *(Done)* — Local Docker Compose stack (OrbStack / Docker + Postgres 16 + Web)
- **INFRA-002** *(Done — live VPS/DNS manual)* — Dedicated German/EU VPS production deployment (Caddy TLS 1.3 + `deploy/vps-init.sh`)
- **INFRA-003** *(Done)* — Automated encrypted PostgreSQL backups (`deploy/backup-postgres.sh`) & verified restore drill (`deploy/restore-drill.sh`)
- **INFRA-004** *(Done)* — GitHub Actions CI/CD (`.github/workflows/ci.yml` & `release.yml`)
