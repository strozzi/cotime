-- =============================================================================
-- ArbeitsZeit — PostgreSQL 16+ Multi-Tenant Database Creation Script (v1)
-- =============================================================================
-- Scope:
--   - A1: Digitale Mitarbeiterakte (practices, employee_types, employees)
--   - A2: Weekly Practice Schedule & NRW Holidays (shift_templates, shift_assignments, public_holidays)
--   - A3: Configurable Vacation & BUrIG Ledger (leave_entitlements, leave_requests, v_employee_leave_balance)
--   - A4: DSGVO-Safe eAU Sick-Leave Status (eau_absences — ZERO diagnosis columns)
--   - D1-D4: Multi-Tenant Row-Level Security (RLS), Immutable Audit Log, DSGVO Art. 15/17 Tracking
--
-- Security & Compliance Guarantees:
--   1. Every business table carries `practice_id UUID NOT NULL` with composite indexes leading on `practice_id`.
--   2. Composite foreign keys `(practice_id, <fk_id>)` prevent cross-tenant references at the schema level.
--   3. PostgreSQL Row-Level Security (ENABLE + FORCE) enforces `practice_id = app_current_practice_id()`
--      in fail-closed mode (unset session variable returns 0 rows).
--   4. All timestamps are stored as UTC (`TIMESTAMPTZ`); `Europe/Berlin` conversion happens only at display/grouping.
--   5. `audit_logs` is strictly append-only (trigger blocks UPDATE/DELETE + REVOKE on application role).
--   6. `eau_absences` stores dates and status ONLY — never medical diagnoses, symptoms, or ICD-10 codes.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extensions
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 2. Application Role (Non-Superuser, NOBYPASSRLS)
-- -----------------------------------------------------------------------------
-- Backend services MUST connect as a role that inherits `arbeitszeit_app`
-- (and NEVER as a superuser or BYPASSRLS role) so RLS is always enforced.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arbeitszeit_app') THEN
        CREATE ROLE arbeitszeit_app NOLOGIN NOBYPASSRLS;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 3. Helper Functions
-- -----------------------------------------------------------------------------

-- Safely reads the current tenant UUID from the transaction-local GUC.
-- Returns NULL when unset or empty, ensuring RLS policies fail closed.
CREATE OR REPLACE FUNCTION app_current_practice_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_practice_id', true), '')::uuid;
$$;

-- Automatically maintains `updated_at_utc` on mutable tables.
CREATE OR REPLACE FUNCTION set_updated_at_utc()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at_utc := now();
    RETURN NEW;
END;
$$;

-- Enforces strict append-only immutability on `audit_logs` (even for table owners).
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is immutable: % operations are strictly forbidden (DSGVO / GoBD compliance)', TG_OP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Tables
-- -----------------------------------------------------------------------------

-- 4.1 Tenants (Medical Practice Customers)
CREATE TABLE IF NOT EXISTS practices (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    bundesland_code     CHAR(2) NOT NULL DEFAULT 'NW' CHECK (
                            bundesland_code IN (
                                'BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV',
                                'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'
                            )
                        ),
    timezone            TEXT NOT NULL DEFAULT 'Europe/Berlin',
    min_daily_staffing  INT NOT NULL DEFAULT 2 CHECK (min_daily_staffing >= 0),
    avv_accepted_at_utc TIMESTAMPTZ,
    avv_version         TEXT,
    status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'offboarding')),
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4.2 Configurable Employee Contract Types per Practice (A1)
CREATE TABLE IF NOT EXISTS employee_types (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id             UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    code                    TEXT NOT NULL CHECK (char_length(trim(code)) > 0),
    display_name            TEXT NOT NULL CHECK (char_length(trim(display_name)) > 0),
    default_weekly_hours    NUMERIC(4,2) NOT NULL CHECK (default_weekly_hours >= 0 AND default_weekly_hours <= 48.00),
    default_annual_vacation NUMERIC(4,1) NOT NULL DEFAULT 30.0 CHECK (default_annual_vacation >= 0 AND default_annual_vacation <= 60.0),
    monthly_eur_cap         NUMERIC(8,2) CHECK (monthly_eur_cap IS NULL OR monthly_eur_cap > 0),
    is_minor_jarbschg       BOOLEAN NOT NULL DEFAULT FALSE,
    berufsschule_credit     BOOLEAN NOT NULL DEFAULT FALSE,
    notdienst_eligible      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (practice_id, code),
    UNIQUE (practice_id, id)
);
CREATE INDEX IF NOT EXISTS idx_employee_types_practice ON employee_types (practice_id, code);

-- 4.3 Employees — Digitale Mitarbeiterakte Light (A1)
CREATE TABLE IF NOT EXISTS employees (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id             UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    external_auth_sub       TEXT,
    employee_type_id        UUID NOT NULL,
    role                    TEXT NOT NULL CHECK (role IN ('praxisleitung', 'teamleitung', 'mitarbeiterin')),
    first_name              TEXT NOT NULL CHECK (char_length(trim(first_name)) > 0),
    last_name               TEXT NOT NULL CHECK (char_length(trim(last_name)) > 0),
    email                   TEXT NOT NULL CHECK (char_length(trim(email)) > 0),
    team_tag                TEXT,
    weekly_target_hours     NUMERIC(4,2) NOT NULL CHECK (weekly_target_hours >= 0 AND weekly_target_hours <= 48.00),
    workdays_per_week       NUMERIC(2,1) NOT NULL DEFAULT 5.0 CHECK (workdays_per_week > 0 AND workdays_per_week <= 6.0),
    is_under_18             BOOLEAN NOT NULL DEFAULT FALSE,
    employment_start_date   DATE NOT NULL,
    employment_end_date     DATE,
    retention_delete_after  DATE,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (employment_end_date IS NULL OR employment_end_date >= employment_start_date),
    UNIQUE (practice_id, email),
    UNIQUE (practice_id, id),
    FOREIGN KEY (practice_id, employee_type_id)
        REFERENCES employee_types (practice_id, id)
        ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_employees_practice_active ON employees (practice_id, is_active, last_name);
CREATE INDEX IF NOT EXISTS idx_employees_practice_auth_sub ON employees (practice_id, external_auth_sub)
    WHERE external_auth_sub IS NOT NULL;

-- 4.4 Shift Templates — Wochenplan Presets (A2)
CREATE TABLE IF NOT EXISTS shift_templates (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    name                TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    color_token         TEXT NOT NULL DEFAULT 'sage' CHECK (color_token IN ('sage', 'peach', 'sand', 'mist', 'neutral')),
    start_time_local    TIME NOT NULL,
    end_time_local      TIME NOT NULL,
    planned_break_mins  INT NOT NULL DEFAULT 30 CHECK (planned_break_mins >= 0 AND planned_break_mins <= 180),
    counts_as_staffed   BOOLEAN NOT NULL DEFAULT TRUE,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_time_local > start_time_local),
    UNIQUE (practice_id, name),
    UNIQUE (practice_id, id)
);
CREATE INDEX IF NOT EXISTS idx_shift_templates_practice ON shift_templates (practice_id, is_active);

-- 4.5 Shift Assignments — Weekly Practice Schedule (A2)
CREATE TABLE IF NOT EXISTS shift_assignments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id         UUID NOT NULL,
    shift_date          DATE NOT NULL,
    shift_template_id   UUID,
    start_utc           TIMESTAMPTZ NOT NULL,
    end_utc             TIMESTAMPTZ NOT NULL,
    planned_break_mins  INT NOT NULL DEFAULT 30 CHECK (planned_break_mins >= 0 AND planned_break_mins <= 180),
    status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    published_at_utc    TIMESTAMPTZ,
    published_by_id     UUID,
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_utc > start_utc),
    UNIQUE (practice_id, employee_id, shift_date),
    FOREIGN KEY (practice_id, employee_id)
        REFERENCES employees (practice_id, id)
        ON DELETE CASCADE,
    FOREIGN KEY (practice_id, shift_template_id)
        REFERENCES shift_templates (practice_id, id)
        ON DELETE SET NULL,
    FOREIGN KEY (practice_id, published_by_id)
        REFERENCES employees (practice_id, id)
        ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_practice_date
    ON shift_assignments (practice_id, shift_date, status);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_practice_employee_date
    ON shift_assignments (practice_id, employee_id, shift_date);

-- 4.6 Leave Entitlements — Configurable Annual Vacation & Carry-Over (A3 / BUrIG)
CREATE TABLE IF NOT EXISTS leave_entitlements (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id             UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id             UUID NOT NULL,
    calendar_year           INT NOT NULL CHECK (calendar_year BETWEEN 2020 AND 2100),
    annual_days             NUMERIC(4,1) NOT NULL CHECK (annual_days >= 0 AND annual_days <= 60.0),
    carry_over_days         NUMERIC(4,1) NOT NULL DEFAULT 0.0 CHECK (carry_over_days >= 0 AND carry_over_days <= 60.0),
    carry_over_expires_on   DATE NOT NULL,
    prorate_part_time       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (practice_id, employee_id, calendar_year),
    FOREIGN KEY (practice_id, employee_id)
        REFERENCES employees (practice_id, id)
        ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_leave_entitlements_practice_year
    ON leave_entitlements (practice_id, calendar_year, employee_id);

-- 4.7 Leave Requests — Vacation Requests & Manager Decisions (A3)
CREATE TABLE IF NOT EXISTS leave_requests (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id         UUID NOT NULL,
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    calculated_workdays NUMERIC(4,1) NOT NULL CHECK (calculated_workdays >= 0),
    label               TEXT,
    status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
    decided_by_id       UUID,
    decided_at_utc      TIMESTAMPTZ,
    decision_reason     TEXT,
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date),
    FOREIGN KEY (practice_id, employee_id)
        REFERENCES employees (practice_id, id)
        ON DELETE CASCADE,
    FOREIGN KEY (practice_id, decided_by_id)
        REFERENCES employees (practice_id, id)
        ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_leave_requests_practice_status
    ON leave_requests (practice_id, status, start_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_practice_employee
    ON leave_requests (practice_id, employee_id, start_date);

-- 4.8 eAU Sick-Leave Status — Strictly DSGVO-Safe (A4)
-- HARD RULE: NEVER add diagnosis, symptom, ICD-10, or free-text medical columns.
CREATE TABLE IF NOT EXISTS eau_absences (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    employee_id         UUID NOT NULL,
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    eau_status          TEXT NOT NULL DEFAULT 'reported' CHECK (eau_status IN ('reported', 'eau_retrieved')),
    manager_notified    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date),
    FOREIGN KEY (practice_id, employee_id)
        REFERENCES employees (practice_id, id)
        ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_eau_absences_practice_dates
    ON eau_absences (practice_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_eau_absences_practice_employee
    ON eau_absences (practice_id, employee_id, start_date);

-- 4.9 Public Holidays & Practice Overrides (NRW Default: 11 Statutory Holidays)
CREATE TABLE IF NOT EXISTS public_holidays (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    holiday_date        DATE NOT NULL,
    name                TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    day_weight          NUMERIC(2,1) NOT NULL DEFAULT 1.0 CHECK (day_weight IN (0.5, 1.0)),
    is_statutory        BOOLEAN NOT NULL DEFAULT TRUE,
    bundesland_code     CHAR(2) NOT NULL DEFAULT 'NW',
    created_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at_utc      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (practice_id, holiday_date)
);
CREATE INDEX IF NOT EXISTS idx_public_holidays_practice_date
    ON public_holidays (practice_id, holiday_date);

-- 4.10 DSGVO Self-Service Requests — Art. 15 Export & Art. 17 Erasure (D3)
CREATE TABLE IF NOT EXISTS gdpr_requests (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id             UUID NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    target_employee_id      UUID,
    requested_by_id         UUID,
    request_type            TEXT NOT NULL CHECK (request_type IN ('art15_export', 'art17_erasure', 'avv_download')),
    status                  TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'rejected')),
    reason                  TEXT,
    requested_at_utc        TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at_utc        TIMESTAMPTZ,
    FOREIGN KEY (practice_id, target_employee_id)
        REFERENCES employees (practice_id, id)
        ON DELETE SET NULL,
    FOREIGN KEY (practice_id, requested_by_id)
        REFERENCES employees (practice_id, id)
        ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_gdpr_requests_practice_time
    ON gdpr_requests (practice_id, requested_at_utc DESC);

-- 4.11 Immutable Audit Log (D3 — Append-Only, No UPDATE / DELETE)
CREATE TABLE IF NOT EXISTS audit_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    practice_id         UUID NOT NULL REFERENCES practices(id) ON DELETE RESTRICT,
    occurred_at_utc     TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_employee_id   UUID,
    actor_display_name  TEXT NOT NULL CHECK (char_length(trim(actor_display_name)) > 0),
    entity_type         TEXT NOT NULL CHECK (char_length(trim(entity_type)) > 0),
    entity_id           UUID NOT NULL,
    action              TEXT NOT NULL CHECK (char_length(trim(action)) > 0),
    reason              TEXT,
    before_json         JSONB,
    after_json          JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_practice_time
    ON audit_logs (practice_id, occurred_at_utc DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_practice_entity
    ON audit_logs (practice_id, entity_type, entity_id);

-- -----------------------------------------------------------------------------
-- 5. Triggers (updated_at_utc & audit_logs Immutability)
-- -----------------------------------------------------------------------------

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'practices',
        'employee_types',
        'employees',
        'shift_templates',
        'shift_assignments',
        'leave_entitlements',
        'leave_requests',
        'eau_absences',
        'public_holidays'
    ] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at
             BEFORE UPDATE ON %I
             FOR EACH ROW
             EXECUTE FUNCTION set_updated_at_utc();',
            tbl, tbl
        );
    END LOOP;
END
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_log_mutation();

-- -----------------------------------------------------------------------------
-- 6. Row-Level Security (RLS — Multi-Tenant Isolation D1)
-- -----------------------------------------------------------------------------

-- 6.1 Tenant table (`practices`) scoped to active `app.current_practice_id`
ALTER TABLE practices ENABLE ROW LEVEL SECURITY;
ALTER TABLE practices FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_practices ON practices;
CREATE POLICY tenant_isolation_practices ON practices
    USING (id = app_current_practice_id())
    WITH CHECK (id = app_current_practice_id());

-- 6.2 All tenant-scoped business tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'employee_types',
        'employees',
        'shift_templates',
        'shift_assignments',
        'leave_entitlements',
        'leave_requests',
        'eau_absences',
        'public_holidays',
        'gdpr_requests',
        'audit_logs'
    ] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_%I ON %I
             USING (practice_id = app_current_practice_id())
             WITH CHECK (practice_id = app_current_practice_id());',
            tbl, tbl
        );
    END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 7. Reporting Views (RLS-Safe via security_invoker = true)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE VIEW v_employee_leave_balance
WITH (security_invoker = true) AS
SELECT
    le.practice_id,
    le.employee_id,
    le.calendar_year,
    le.annual_days,
    le.carry_over_days,
    le.carry_over_expires_on,
    COALESCE(
        SUM(lr.calculated_workdays) FILTER (
            WHERE lr.status = 'approved' AND lr.end_date < CURRENT_DATE
        ),
        0.0
    )::NUMERIC(5,1) AS taken_days,
    COALESCE(
        SUM(lr.calculated_workdays) FILTER (
            WHERE lr.status IN ('approved', 'pending') AND lr.end_date >= CURRENT_DATE
        ),
        0.0
    )::NUMERIC(5,1) AS planned_days,
    (
        le.annual_days
        + CASE WHEN CURRENT_DATE <= le.carry_over_expires_on THEN le.carry_over_days ELSE 0.0 END
        - COALESCE(
            SUM(lr.calculated_workdays) FILTER (WHERE lr.status IN ('approved', 'pending')),
            0.0
        )
    )::NUMERIC(5,1) AS remaining_days
FROM leave_entitlements le
LEFT JOIN leave_requests lr
    ON lr.practice_id = le.practice_id
   AND lr.employee_id = le.employee_id
   AND EXTRACT(YEAR FROM lr.start_date)::INT = le.calendar_year
GROUP BY
    le.practice_id,
    le.employee_id,
    le.calendar_year,
    le.annual_days,
    le.carry_over_days,
    le.carry_over_expires_on;

-- -----------------------------------------------------------------------------
-- 8. Least-Privilege Grants for `arbeitszeit_app`
-- -----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO arbeitszeit_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
    practices,
    employee_types,
    employees,
    shift_templates,
    shift_assignments,
    leave_entitlements,
    leave_requests,
    eau_absences,
    public_holidays,
    gdpr_requests
TO arbeitszeit_app;

-- Append-only permissions on `audit_logs`
GRANT SELECT, INSERT ON audit_logs TO arbeitszeit_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM arbeitszeit_app;

-- View access
GRANT SELECT ON v_employee_leave_balance TO arbeitszeit_app;

-- Function execution
GRANT EXECUTE ON FUNCTION app_current_practice_id() TO arbeitszeit_app;

COMMIT;
