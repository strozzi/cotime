# 03 · ArbeitsZeit — Multi-Tenant Database & OpenAPI 3.1 Contract Design

> **Architectural Rule:** Frontend and Backend are **strictly separated** (`.NET 9` ASP.NET Core Web API + `Keycloak` OIDC). Every single interaction between the Frontend and Backend flows over **HTTPS (TLS 1.3)** using a versioned **OpenAPI 3.1** specification (`/openapi/v1.json`). Multi-tenancy (`practice_id`) is enforced at **both** the API authorization layer and the **PostgreSQL Row-Level Security (RLS)** layer.
>
> **Canonical Executable SQL Scripts:**
> - Schema & RLS DDL: [`database/001_create_schema.sql`](../../database/001_create_schema.sql)
> - NRW Dev Seed: [`database/002_seed_nrw_dev.sql`](../../database/002_seed_nrw_dev.sql)
> - RLS & Audit Immutability Verification: [`database/verify_rls_and_immutability.sql`](../../database/verify_rls_and_immutability.sql)

---

## 1. Entity-Relationship Diagram (v1 Core + DSGVO)

```mermaid
erDiagram
    practices ||--o{ employee_types : defines
    practices ||--o{ employees : employs
    practices ||--o{ shift_templates : defines
    practices ||--o{ shift_assignments : schedules
    practices ||--o{ leave_entitlements : configures
    practices ||--o{ leave_requests : manages
    practices ||--o{ eau_absences : tracks
    practices ||--o{ public_holidays : overrides
    practices ||--o{ gdpr_requests : tracks
    practices ||--o{ audit_logs : records
    employee_types ||--o{ employees : categorizes
    employees ||--o{ shift_assignments : assigned
    employees ||--o{ leave_entitlements : has
    employees ||--o{ leave_requests : submits
    employees ||--o{ eau_absences : reports
```

---

## 2. PostgreSQL Multi-Tenant Schema (Summary — See `database/001_create_schema.sql`)

### 2.1 Core Conventions
- **Tenant Isolation:** Every business table has `practice_id UUID NOT NULL REFERENCES practices(id)`, composite tenant foreign keys `(practice_id, <fk_id>)`, and composite indexes leading with `practice_id`.
- **Timestamps:** All timestamps stored in **UTC (`TIMESTAMPTZ`)**; converted to `Europe/Berlin` solely at the display/grouping layer.
- **DSGVO Guardrail:** `eau_absences` contains **zero** diagnosis, ICD-10, or free-text medical columns.
- **Immutability:** `audit_logs` has database-level `REVOKE UPDATE, DELETE, TRUNCATE` on `arbeitszeit_app` + `BEFORE UPDATE OR DELETE` trigger protection.

```sql
-- 1. Tenants (Medical Practice Customers)
CREATE TABLE practices (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    bundesland_code     CHAR(2) NOT NULL DEFAULT 'NW', -- NRW default ('NW')
    timezone            TEXT NOT NULL DEFAULT 'Europe/Berlin',
    avv_accepted_at_utc TIMESTAMPTZ,
    avv_version         TEXT,
    status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'offboarding')),
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Configurable Employee Types per Practice
CREATE TABLE employee_types (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id             UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    code                    TEXT NOT NULL, -- VOLLZEIT_MFA, TEILZEIT_MFA, MINIJOB, AZUBI_U18, ARZT
    display_name            TEXT NOT NULL,
    default_weekly_hours    NUMERIC(4,2) NOT NULL,
    default_annual_vacation NUMERIC(4,1) NOT NULL DEFAULT 30.0,
    monthly_eur_cap         NUMERIC(8,2), -- e.g. 556.00 for Minijob
    is_minor_jarbschg       BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (practice_id, code)
);

-- 3. Employees (Digitale Mitarbeiterakte — A1)
CREATE TABLE employees (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id             UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    external_auth_sub       TEXT, -- OIDC subject ID from Identity Provider
    employee_type_id        UUID NOT NULL REFERENCES employee_types(id),
    role                    TEXT NOT NULL CHECK (role IN ('praxisleitung', 'teamleitung', 'mitarbeiterin')),
    first_name              TEXT NOT NULL,
    last_name               TEXT NOT NULL,
    email                   TEXT NOT NULL,
    weekly_target_hours     NUMERIC(4,2) NOT NULL,
    is_under_18             BOOLEAN NOT NULL DEFAULT FALSE,
    employment_start_date   DATE NOT NULL,
    employment_end_date     DATE,
    retention_delete_after  DATE, -- DSGVO Art. 17 automated deletion schedule
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (practice_id, email)
);
CREATE INDEX idx_employees_practice ON employees (practice_id, is_active);

-- 4. Shift Templates & Weekly Assignments (Wochenplan — A2)
CREATE TABLE shift_templates (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    name                TEXT NOT NULL, -- Frühdienst, Spätdienst, Berufsschule
    color_token         TEXT NOT NULL, -- sage, peach, sand, mist
    start_time_local    TIME NOT NULL,
    end_time_local      TIME NOT NULL,
    planned_break_mins  INT NOT NULL DEFAULT 30,
    counts_as_staffed   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE shift_assignments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id         UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    shift_date          DATE NOT NULL,
    shift_template_id   UUID REFERENCES shift_templates(id),
    start_utc           TIMESTAMPTZ NOT NULL,
    end_utc             TIMESTAMPTZ NOT NULL,
    planned_break_mins  INT NOT NULL DEFAULT 30,
    status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (practice_id, employee_id, shift_date)
);
CREATE INDEX idx_shifts_practice_date ON shift_assignments (practice_id, shift_date);

-- 5. Vacation Entitlements & Requests (Urlaub — A3)
CREATE TABLE leave_entitlements (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id                 UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id                 UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    calendar_year               INT NOT NULL,
    annual_days                 NUMERIC(4,1) NOT NULL,
    carry_over_days             NUMERIC(4,1) NOT NULL DEFAULT 0.0,
    carry_over_expires_on       DATE NOT NULL, -- e.g. YYYY-03-31
    prorate_part_time           BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (practice_id, employee_id, calendar_year)
);

CREATE TABLE leave_requests (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id         UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    calculated_workdays NUMERIC(4,1) NOT NULL, -- Excludes weekends & NRW holidays
    label               TEXT,
    status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
    decided_by_id       UUID REFERENCES employees(id),
    decided_at_utc      TIMESTAMPTZ,
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_leave_practice_status ON leave_requests (practice_id, status, start_date);

-- 6. eAU Sick-Leave Status (DSGVO-Safe — A4: NO DIAGNOSES EVER)
CREATE TABLE eau_absences (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id         UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    eau_status          TEXT NOT NULL DEFAULT 'reported' CHECK (eau_status IN ('reported', 'eau_retrieved')),
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_eau_practice_dates ON eau_absences (practice_id, start_date, end_date);

-- 7. Public Holidays & Practice Overrides (NRW default)
CREATE TABLE public_holidays (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    holiday_date        DATE NOT NULL,
    name                TEXT NOT NULL,
    day_weight          NUMERIC(2,1) NOT NULL DEFAULT 1.0, -- 1.0 full holiday, 0.5 for 24./31.12.
    UNIQUE (practice_id, holiday_date)
);

-- 8. Immutable Audit Log (D3 — No UPDATE / DELETE)
CREATE TABLE audit_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id),
    occurred_at_utc     TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_employee_id   UUID,
    actor_display_name  TEXT NOT NULL,
    entity_type         TEXT NOT NULL,
    entity_id           UUID NOT NULL,
    action              TEXT NOT NULL,
    reason              TEXT,
    diff_json           JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_audit_practice_time ON audit_logs (practice_id, occurred_at_utc DESC);
```

### 2.2 PostgreSQL Row-Level Security (RLS) Policy (D1)
Applied to **every** tenant-scoped table (`employees`, `employee_types`, `shift_templates`, `shift_assignments`, `leave_entitlements`, `leave_requests`, `eau_absences`, `public_holidays`, `audit_logs`):

```sql
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_employees ON employees
    USING (practice_id = current_setting('app.current_practice_id', true)::uuid)
    WITH CHECK (practice_id = current_setting('app.current_practice_id', true)::uuid);
```

> **How `.NET` activates RLS safely per request:** An ASP.NET Core `DbConnectionInterceptor` (EF Core) or middleware opens the transaction and executes `SELECT set_config('app.current_practice_id', @practiceId, true);` using the verified `practice_id` claim from the user's signed JWT — making cross-tenant leakage **mathematically impossible** even if a developer forgets a `WHERE practice_id = ...` clause.

---

## 3. OpenAPI 3.1 Contract Design (Frontend ↔ `.NET` Backend)

### 3.1 Transport & Contract Standards
- **Protocol:** HTTPS only (TLS 1.3, HSTS enabled, strict CORS allow-list for the frontend origin).
- **Versioning:** URI-prefixed `/api/v1/...`.
- **Error Format:** Standard **RFC 9457 `application/problem+json`** (`type`, `title`, `status`, `detail`, `errors`).
- **Contract-First / Codegen Pipeline:**
  1. `.NET 9` generates the canonical `openapi.json` (OpenAPI 3.1) automatically via `Microsoft.AspNetCore.OpenApi` + `Scalar` / `Swagger UI`.
  2. CI exports `openapi.json` into a shared contract artifact.
  3. The Frontend runs `openapi-typescript` (or `orval`) to generate **100% strongly typed API clients & DTOs** — zero manual fetch types, zero drift between frontend and backend.

### 3.2 Core v1 OpenAPI Endpoint Catalog

| Domain | Method & Path | Role Access | Purpose |
|---|---|---|---|
| **Session** | `GET /api/v1/me` | All | Returns current user, role, active `practice_id`, and practice metadata |
| **Employees (A1)** | `GET /api/v1/employees` | Praxisleitung, Teamleitung | List practice staff with contract & vacation summary |
| **Employees (A1)** | `POST /api/v1/employees` | Praxisleitung | Create new employee profile & initial vacation entitlement |
| **Employees (A1)** | `PATCH /api/v1/employees/{id}` | Praxisleitung | Update weekly hours, contract type, active status |
| **Schedules (A2)** | `GET /api/v1/schedules/week?isoWeek=2026-W23` | All | Fetch weekly schedule + NRW holidays + ArbZG validation flags |
| **Schedules (A2)** | `PUT /api/v1/schedules/assignments` | Praxisleitung, Teamleitung | Upsert shift cell & return live ArbZG/coverage check |
| **Schedules (A2)** | `POST /api/v1/schedules/week/{isoWeek}/publish` | Praxisleitung, Teamleitung | Validate & publish weekly plan to team |
| **Vacation (A3)** | `GET /api/v1/employees/{id}/leave-balance?year=2026` | Self / Manager | Return BUrIG ledger (Annual, Carry-Over, Taken, Planned, Remaining) |
| **Vacation (A3)** | `PATCH /api/v1/employees/{id}/leave-entitlement` | Praxisleitung | Configure annual vacation days & part-time pro-rata |
| **Vacation (A3)** | `POST /api/v1/leave-requests` | All | Submit vacation request (server computes NRW-adjusted workdays) |
| **Vacation (A3)** | `POST /api/v1/leave-requests/{id}/decision` | Praxisleitung, Teamleitung | Approve or decline vacation request (writes Audit Log) |
| **eAU (A4)** | `POST /api/v1/absences/eau` | All | Report DSGVO-safe sick-leave date range (no diagnosis fields accepted) |
| **DSGVO (D3)** | `GET /api/v1/gdpr/avv` | Praxisleitung | Download signed Art. 28 AVV PDF for this practice |
| **DSGVO (D3)** | `POST /api/v1/gdpr/employees/{id}/export` | Praxisleitung | Generate Art. 15 personal data export (JSON/PDF) |
| **DSGVO (D3)** | `POST /api/v1/gdpr/employees/{id}/erase` | Praxisleitung | Trigger Art. 17 anonymization/deletion workflow |
| **Audit (D3)** | `GET /api/v1/audit-logs` | Praxisleitung | Read-only immutable audit trail |
