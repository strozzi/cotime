# ArbeitsZeit — Backend Implementation Prompts (`.NET 9` + OpenAPI 3.1 + Keycloak)

Copy and paste these prompts **one ticket at a time** (one PR per ticket) in the recommended build order below. Every prompt is aligned with `AGENTS.md`, `database/001_create_schema.sql`, and `docs/architecture/01–04`.

Recommended execution order:
1. **`BE-002`** — `.NET 9` Solution Scaffold, OpenAPI 3.1 & PostgreSQL RLS Middleware
2. **`BE-003`** — Pure German Compliance Engine (`ArbeitsZeit.Compliance`)
3. **`BE-006`** — Keycloak EU Container, Isolated `keycloak` DB & Realm Export
4. **`BE-004`** — v1 Core REST APIs (A1–A4)
5. **`BE-005`** — DSGVO Self-Service APIs (D3–D4)
6. **`BE-007`** — `apps/api` Dockerfile, Compose Wiring & Caddy `/api/*` Routing

---

## Prompt 1 — `BE-002` (Solution Scaffold, OpenAPI 3.1 & RLS Middleware)

```text
Implement ticket BE-002 (tickets/backend/backlog/BE-002.md).

Context & hard rules (see AGENTS.md and database/001_create_schema.sql):
- Stack: .NET 9 (ASP.NET Core Web API + Npgsql + EF Core 9 + native OpenAPI 3.1 via Microsoft.AspNetCore.OpenApi).
- Clean Architecture layout inside apps/api/:
  - ArbeitsZeit.sln
  - src/ArbeitsZeit.Api
  - src/ArbeitsZeit.Application
  - src/ArbeitsZeit.Compliance (zero external dependencies)
  - src/ArbeitsZeit.Infrastructure
  - tests/ArbeitsZeit.Compliance.Tests (xUnit)
  - tests/ArbeitsZeit.Integration.Tests (xUnit)
- Canonical schema ownership stays in database/001_create_schema.sql. Map EF Core 9 explicitly to the existing snake_case tables, columns, and v_employee_leave_balance view — do NOT drop or overwrite RLS policies or triggers with EF migrations.
- Always connect using the non-superuser role `arbeitszeit_svc` (NOBYPASSRLS).
- Implement TenantSessionInterceptor executing `SELECT set_config('app.current_practice_id', @practiceId, true);` inside every DB transaction from the verified JWT `practice_id` claim.
- Configure OpenAPI 3.1 at `/openapi/v1.json`, Scalar UI in Development only, RFC 9457 ProblemDetails error handling, and strict CORS allow-list (`FRONTEND_ORIGIN`).
- Configure Keycloak JWT Bearer auth with policies: `PraxisleitungOnly`, `ManagerOrAbove`, `PracticeMember` (claims: `sub`, `practice_id`, `role`).
- Add `/health` and `/health/ready` endpoints.
- Implement `AuditLogService` writing immutable `audit_logs` rows (requiring a non-empty `reason` for manual edits/approvals; reject missing reason with 400 ProblemDetails).

Deliverables:
- All projects build and pass `dotnet test`.
- Check off completed items in BE-002.md and move it to tickets/backend/done/ when all acceptance criteria pass.
```

---

## Prompt 2 — `BE-003` (Pure German Compliance Engine)

```text
Implement ticket BE-003 (tickets/backend/backlog/BE-003.md) inside apps/api/src/ArbeitsZeit.Compliance and apps/api/tests/ArbeitsZeit.Compliance.Tests.

Hard rules:
- `ArbeitsZeit.Compliance` MUST have zero database, HTTP, EF Core, or ASP.NET Core dependencies — pure deterministic C# domain logic only.
- Implement all rules from docs/architecture/01_FEATURE_SET_AND_ROADMAP.md:
  1. ArbZG §3: 8h/day soft limit, 10.0h/day hard ceiling, 24-week rolling average ≤ 8h/day; Azubi <18y (JArbSchG) max 8.0h/day.
  2. ArbZG §4: >6h → ≥30m break, >9h → ≥45m break, split blocks ≥15m; alert at 5h45m; `BREAK_TOO_LONG` >90m unless split-shift; Azubi <18y: ≥30m after 4.5h, ≥60m after 6h.
  3. ArbZG §5: ≥11.0h uninterrupted rest between consecutive shifts (UTC inputs, DST-safe using `Europe/Berlin`).
  4. Holiday Engine: Computus Easter algorithm computing all 11 NRW statutory holidays (incl. Fronleichnam & Allerheiligen) + all 16 German Bundesländer via `bundesland_code`, honoring `public_holidays` practice overrides (e.g., 24.12 / 31.12 = 0.5 day).
  5. BUrIG Vacation Ledger & Coverage: exclude weekends & statutory holidays, apply part-time pro-rata, expire `Resturlaub` on 31 March, emit `UNDERSTAFFED_COVERAGE` when active staffing < `min_daily_staffing`.
  6. Minijob Guardrail: 556 EUR/month cap alerts at 85% and 95%.
- Add table-driven xUnit `[Theory]` tests covering boundary values (6h, 9h, 10h, 11h), Europe/Berlin March/October DST transitions, NRW 2026–2027 holidays, and 31 March carry-over expiry.

Deliverables:
- ≥95% test coverage passing via `dotnet test`.
- Check off completed items in BE-003.md and move it to tickets/backend/done/.
```

---

## Prompt 3 — `BE-006` (Keycloak EU Container, Separate DB & Demo Seed)

```text
Implement ticket BE-006 (tickets/backend/backlog/BE-006.md).

Requirements:
- Keep Keycloak strictly isolated from the RLS-enforced `arbeitszeit` database by creating a separate `keycloak` database and `keycloak_svc` role in PostgreSQL via a Docker init script (ensure `arbeitszeit_svc` has zero permissions on `keycloak`).
- Add `keycloak` (`quay.io/keycloak/keycloak:26.x`) to docker-compose.yml (local dev port 8081) and docker-compose.prod.yml (internal network, ready for Caddy TLS 1.3).
- Create reproducible realm export `deploy/keycloak/arbeitszeit-realm.json` with:
  - Realm: `arbeitszeit`
  - Client: `arbeitszeit-web` (OAuth 2.1 Authorization Code + PKCE)
  - Protocol mappers adding `practice_id` and `role` (`praxisleitung`, `teamleitung`, `mitarbeiterin`) to tokens
  - WebAuthn / Passkeys + TOTP 2FA enabled (required for `praxisleitung`)
  - Local dev test users (1 praxisleitung, 1 teamleitung, 1 mitarbeiterin) for `Praxis am Lindenpark` (`11111111-1111-1111-1111-111111111111`)
- Add idempotent `database/004_seed_demo_employees_dev.sql` linking sample employees, shifts, and leave requests to the Keycloak dev users via `external_auth_sub`.
- Update `AGENTS.md` Open Points / TODOs once done.

Deliverables:
- Keycloak boots cleanly in Docker Compose on its isolated `keycloak` database.
- Dev token contains `sub`, `practice_id`, and `role` claims.
- Check off completed items in BE-006.md and move it to tickets/backend/done/.
```

---

## Prompt 4 — `BE-004` (v1 Core REST APIs: A1–A4)

```text
Implement ticket BE-004 (tickets/backend/backlog/BE-004.md) in apps/api/.

Implement all v1 OpenAPI 3.1 endpoints from docs/architecture/03_DATABASE_AND_OPENAPI_DESIGN.md:
- Session & Dashboard: `GET /api/v1/me`, `GET /api/v1/dashboard/today`
- Employees (A1): `GET /api/v1/employees`, `POST /api/v1/employees`, `PATCH /api/v1/employees/{id}` (audit log on updates)
- Schedules (A2): `GET /api/v1/schedules/week?isoWeek=...`, `PUT /api/v1/schedules/assignments`, `POST /api/v1/schedules/week/{isoWeek}/publish` (runs `ArbeitsZeit.Compliance` pre-publish validation + audit log)
- Vacation (A3): `GET /api/v1/employees/{id}/leave-balance?year=...`, `PATCH /api/v1/employees/{id}/leave-entitlement`, `POST /api/v1/leave-requests`, `POST /api/v1/leave-requests/{id}/decision` (server calculates NRW-adjusted workdays + mandatory `reason` + immutable audit log)
- eAU (A4): `POST /api/v1/absences/eau`, `GET /api/v1/absences/eau` — strictly use `JsonUnmappedMemberHandling.Disallow` so any unknown/diagnosis/ICD-10 field is rejected with `400 Bad Request`.

Export the updated `/openapi/v1.json` snapshot for frontend `openapi-typescript` codegen.
Add integration tests verifying RBAC, PostgreSQL RLS isolation, and eAU diagnosis-field rejection against PostgreSQL 16.
Check off completed items in BE-004.md and move it to tickets/backend/done/.
```

---

## Prompt 5 — `BE-005` (DSGVO Self-Service APIs: D3–D4)

```text
Implement ticket BE-005 (tickets/backend/backlog/BE-005.md) in apps/api/.

Implement `PraxisleitungOnly` endpoints enforcing PostgreSQL RLS:
- `GET /api/v1/gdpr/avv` — Return Art. 28 AVV & TOMs PDF scoped to active practice; log `avv_download` in `gdpr_requests`.
- `POST /api/v1/gdpr/employees/{id}/export` — Generate Art. 15 personal data export (JSON/PDF) for that employee only (profile, shifts, leave, eAU dates); log in `gdpr_requests` & `audit_logs`.
- `POST /api/v1/gdpr/employees/{id}/erase` — Execute Art. 17 anonymization/deletion workflow (verify retention_delete_after or explicit reason); preserve immutable `audit_logs` integrity; log in `gdpr_requests` & `audit_logs`.
- `GET /api/v1/audit-logs` — Paginated, filterable read-only audit trail.

Add integration tests confirming non-managers receive 403, Art. 15 exports contain zero cross-employee/cross-tenant data, and Art. 17 erasure keeps `audit_logs` immutable.
Check off completed items in BE-005.md and move it to tickets/backend/done/.
```

---

## Prompt 6 — `BE-007` (API Dockerfile, Compose Wiring & Caddy Proxy)

```text
Implement ticket BE-007 (tickets/backend/backlog/BE-007.md).

Requirements:
- Create multi-stage `apps/api/Dockerfile` (`mcr.microsoft.com/dotnet/sdk:9.0` → `mcr.microsoft.com/dotnet/aspnet:9.0-alpine`), non-root user, port 5000, HEALTHCHECK on `/health`.
- Uncomment and wire `api` in `docker-compose.yml` (using `arbeitszeit_svc` DB credentials and `keycloak` authority).
- Wire `api` and `keycloak` into `docker-compose.prod.yml` and uncomment `/api/*` reverse-proxy routing in `deploy/Caddyfile` (TLS 1.3 only, Postgres port 5432 never exposed publicly).
- Validate both compose configs (`docker compose config --quiet` and prod override).
- Verify full local Docker stack (`postgres`, `keycloak`, `api`, `web`) starts healthy and passes end-to-end smoke check (Keycloak token → `GET /api/v1/me` → `GET /api/v1/employees` → RLS isolation).
- Update `AGENTS.md` and `deploy/README.md`, check off BE-007.md, and move it to tickets/backend/done/.
```
