-- =============================================================================
-- ArbeitsZeit — Development Seed Script (NRW Practice + Holidays + Templates)
-- =============================================================================
-- Purpose:
--   Idempotent seed script for local development and Docker initialization.
--   Creates one sample NRW practice ("Praxis am Lindenpark"), 5 standard German
--   medical practice employee types, 4 Fresh Botanical shift templates, and
--   NRW's 11 statutory holidays for 2026 & 2027 (plus optional 24.12 / 31.12 half-days).
--
-- Usage:
--   psql "$DATABASE_URL" -f database/001_create_schema.sql -f database/002_seed_nrw_dev.sql
-- =============================================================================

BEGIN;

-- Set tenant session context so RLS allows seeding the sample practice
SELECT set_config('app.current_practice_id', '11111111-1111-1111-1111-111111111111', true);

-- 1. Sample NRW Practice
INSERT INTO practices (
    id,
    name,
    bundesland_code,
    timezone,
    min_daily_staffing,
    avv_accepted_at_utc,
    avv_version,
    status
) VALUES (
    '11111111-1111-1111-1111-111111111111',
    'Praxis am Lindenpark',
    'NW',
    'Europe/Berlin',
    4,
    now(),
    '2026-v1',
    'active'
)
ON CONFLICT (id) DO NOTHING;

-- 2. Default German Medical Practice Employee Types
INSERT INTO employee_types (
    practice_id,
    code,
    display_name,
    default_weekly_hours,
    default_annual_vacation,
    monthly_eur_cap,
    is_minor_jarbschg,
    berufsschule_credit,
    notdienst_eligible
) VALUES
    ('11111111-1111-1111-1111-111111111111', 'VOLLZEIT_MFA', 'Vollzeit MFA',          38.50, 30.0, NULL,   FALSE, FALSE, FALSE),
    ('11111111-1111-1111-1111-111111111111', 'TEILZEIT_MFA', 'Teilzeit MFA',          25.00, 30.0, NULL,   FALSE, FALSE, FALSE),
    ('11111111-1111-1111-1111-111111111111', 'MINIJOB',      'Minijob (556 €)',       10.00, 20.0, 556.00, FALSE, FALSE, FALSE),
    ('11111111-1111-1111-1111-111111111111', 'AZUBI_U18',    'Auszubildende (<18 J.)', 38.50, 30.0, NULL,  TRUE,  TRUE,  FALSE),
    ('11111111-1111-1111-1111-111111111111', 'ARZT',         'Angestellte Ärztin',    40.00, 30.0, NULL,   FALSE, FALSE, TRUE)
ON CONFLICT (practice_id, code) DO NOTHING;

-- 3. Default Fresh Botanical Shift Templates
INSERT INTO shift_templates (
    practice_id,
    name,
    color_token,
    start_time_local,
    end_time_local,
    planned_break_mins,
    counts_as_staffed
) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Frühdienst',    'sage',  '07:30', '14:00', 30, TRUE),
    ('11111111-1111-1111-1111-111111111111', 'Spätdienst',    'peach', '12:00', '18:30', 30, TRUE),
    ('11111111-1111-1111-1111-111111111111', 'Sprechstunde',  'sage',  '08:00', '16:30', 45, TRUE),
    ('11111111-1111-1111-1111-111111111111', 'Berufsschule',  'sand',  '08:00', '14:00', 30, FALSE)
ON CONFLICT (practice_id, name) DO NOTHING;

-- 4. NRW Statutory Holidays (11 Days) + Practice Half-Day Rules (2026 & 2027)
INSERT INTO public_holidays (
    practice_id,
    holiday_date,
    name,
    day_weight,
    is_statutory,
    bundesland_code
) VALUES
    -- 2026 (NRW)
    ('11111111-1111-1111-1111-111111111111', '2026-01-01', 'Neujahr',                    1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-04-03', 'Karfreitag',                 1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-04-06', 'Ostermontag',                1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-05-01', 'Tag der Arbeit',             1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-05-14', 'Christi Himmelfahrt',        1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-05-25', 'Pfingstmontag',              1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-06-04', 'Fronleichnam (NRW)',         1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-10-03', 'Tag der Deutschen Einheit',  1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-11-01', 'Allerheiligen (NRW)',        1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-12-24', 'Heiligabend (Praxisregel)',  0.5, FALSE, 'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-12-25', '1. Weihnachtstag',           1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-12-26', '2. Weihnachtstag',           1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2026-12-31', 'Silvester (Praxisregel)',    0.5, FALSE, 'NW'),

    -- 2027 (NRW)
    ('11111111-1111-1111-1111-111111111111', '2027-01-01', 'Neujahr',                    1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-03-26', 'Karfreitag',                 1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-03-29', 'Ostermontag',                1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-05-01', 'Tag der Arbeit',             1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-05-06', 'Christi Himmelfahrt',        1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-05-17', 'Pfingstmontag',              1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-05-27', 'Fronleichnam (NRW)',         1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-10-03', 'Tag der Deutschen Einheit',  1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-11-01', 'Allerheiligen (NRW)',        1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-12-24', 'Heiligabend (Praxisregel)',  0.5, FALSE, 'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-12-25', '1. Weihnachtstag',           1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-12-26', '2. Weihnachtstag',           1.0, TRUE,  'NW'),
    ('11111111-1111-1111-1111-111111111111', '2027-12-31', 'Silvester (Praxisregel)',    0.5, FALSE, 'NW')
ON CONFLICT (practice_id, holiday_date) DO NOTHING;

COMMIT;
