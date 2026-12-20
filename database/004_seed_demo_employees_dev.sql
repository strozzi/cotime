-- =============================================================================
-- ArbeitsZeit — Development Demo Employees, Leave & Shifts Seed (NRW)
-- =============================================================================
-- Links sample employees inside `Praxis am Lindenpark` to the 3 local dev
-- Keycloak users defined in `deploy/keycloak/arbeitszeit-realm.json`.
-- Strictly idempotent (`ON CONFLICT DO NOTHING`) and DEV-ONLY.
-- =============================================================================

BEGIN;

SELECT set_config('app.current_practice_id', '11111111-1111-1111-1111-111111111111', true);

-- 1. Demo Employees linked via external_auth_sub (Keycloak user IDs)
INSERT INTO employees (
    id, practice_id, external_auth_sub, employee_type_id, role,
    first_name, last_name, email, team_tag,
    weekly_target_hours, workdays_per_week, is_under_18, employment_start_date
)
SELECT
    '22222222-2222-2222-2222-000000000001',
    '11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-0000-0000-0000-000000000001',
    et.id,
    'praxisleitung',
    'Anna', 'Becker', 'anna.becker@lindenpark.de', 'Leitung',
    40.00, 5.0, FALSE, '2022-01-01'
FROM employee_types et
WHERE et.practice_id = '11111111-1111-1111-1111-111111111111' AND et.code = 'ARZT'
ON CONFLICT (practice_id, email) DO NOTHING;

INSERT INTO employees (
    id, practice_id, external_auth_sub, employee_type_id, role,
    first_name, last_name, email, team_tag,
    weekly_target_hours, workdays_per_week, is_under_18, employment_start_date
)
SELECT
    '22222222-2222-2222-2222-000000000002',
    '11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-0000-0000-0000-000000000002',
    et.id,
    'teamleitung',
    'Laura', 'Meier', 'laura.meier@lindenpark.de', 'Anmeldung',
    38.50, 5.0, FALSE, '2023-03-01'
FROM employee_types et
WHERE et.practice_id = '11111111-1111-1111-1111-111111111111' AND et.code = 'VOLLZEIT_MFA'
ON CONFLICT (practice_id, email) DO NOTHING;

INSERT INTO employees (
    id, practice_id, external_auth_sub, employee_type_id, role,
    first_name, last_name, email, team_tag,
    weekly_target_hours, workdays_per_week, is_under_18, employment_start_date
)
SELECT
    '22222222-2222-2222-2222-000000000003',
    '11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-0000-0000-0000-000000000003',
    et.id,
    'mitarbeiterin',
    'Sophie', 'Schulz', 'sophie.schulz@lindenpark.de', 'Labor',
    25.00, 4.0, FALSE, '2024-09-01'
FROM employee_types et
WHERE et.practice_id = '11111111-1111-1111-1111-111111111111' AND et.code = 'TEILZEIT_MFA'
ON CONFLICT (practice_id, email) DO NOTHING;

-- 2. 2026 Leave Entitlements
INSERT INTO leave_entitlements (
    practice_id, employee_id, calendar_year, annual_days, carry_over_days, carry_over_expires_on, prorate_part_time
) VALUES
    ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-000000000001', 2026, 30.0, 2.0, '2026-03-31', FALSE),
    ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-000000000002', 2026, 30.0, 4.0, '2026-03-31', TRUE),
    ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-000000000003', 2026, 24.0, 0.0, '2026-03-31', TRUE)
ON CONFLICT (practice_id, employee_id, calendar_year) DO NOTHING;

-- 3. Sample Weekly Shift Assignments (KW 23, 2026 — Fronleichnam week)
INSERT INTO shift_assignments (
    practice_id, employee_id, shift_date, shift_template_id, start_utc, end_utc, planned_break_mins, status
)
SELECT
    '11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-000000000002',
    '2026-06-01'::date,
    st.id,
    '2026-06-01 05:30:00+00'::timestamptz,
    '2026-06-01 12:00:00+00'::timestamptz,
    30,
    'published'
FROM shift_templates st
WHERE st.practice_id = '11111111-1111-1111-1111-111111111111' AND st.name = 'Frühdienst'
ON CONFLICT (practice_id, employee_id, shift_date) DO NOTHING;

INSERT INTO shift_assignments (
    practice_id, employee_id, shift_date, shift_template_id, start_utc, end_utc, planned_break_mins, status
)
SELECT
    '11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-000000000003',
    '2026-06-01'::date,
    st.id,
    '2026-06-01 10:00:00+00'::timestamptz,
    '2026-06-01 16:30:00+00'::timestamptz,
    30,
    'published'
FROM shift_templates st
WHERE st.practice_id = '11111111-1111-1111-1111-111111111111' AND st.name = 'Spätdienst'
ON CONFLICT (practice_id, employee_id, shift_date) DO NOTHING;

COMMIT;
