-- =============================================================================
-- ArbeitsZeit — PostgreSQL RLS & Audit Immutability Verification Script
-- =============================================================================
-- Runs inside a rolled-back transaction to prove:
--   1. Fail-closed RLS: unset `app.current_practice_id` returns 0 rows.
--   2. Cross-tenant isolation: Practice A cannot see Practice B data.
--   3. Audit immutability: UPDATE and DELETE on `audit_logs` raise an exception.
-- =============================================================================

BEGIN;

-- Switch to the non-superuser application role
SET LOCAL ROLE arbeitszeit_app;

-- Setup Tenant A
SELECT set_config('app.current_practice_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
INSERT INTO practices (id, name, bundesland_code)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Praxis Alpha', 'NW');

INSERT INTO audit_logs (practice_id, actor_display_name, entity_type, entity_id, action, reason)
VALUES (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'Dr. Anna Becker',
    'practice',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'created',
    'Initial onboarding'
);

-- Setup Tenant B
SELECT set_config('app.current_practice_id', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
INSERT INTO practices (id, name, bundesland_code)
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Praxis Beta', 'NW');

-- Assertions
DO $$
DECLARE
    v_count INT;
    v_mutation_blocked BOOLEAN := FALSE;
BEGIN
    -- Test 1: Fail-closed when tenant context is cleared
    PERFORM set_config('app.current_practice_id', '', true);
    SELECT count(*) INTO v_count FROM practices;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: Expected 0 practices with empty tenant context, got %', v_count;
    END IF;

    -- Test 2: Tenant B sees ONLY Tenant B (1 row) and cannot see Tenant A's audit log
    PERFORM set_config('app.current_practice_id', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
    SELECT count(*) INTO v_count FROM practices;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FAIL: Expected 1 practice for Tenant B, got %', v_count;
    END IF;

    SELECT count(*) INTO v_count FROM audit_logs;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: Tenant B leaked % audit_logs rows from Tenant A', v_count;
    END IF;

    -- Test 3: audit_logs UPDATE is rejected
    PERFORM set_config('app.current_practice_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
    BEGIN
        UPDATE audit_logs SET reason = 'tampered';
    EXCEPTION WHEN OTHERS THEN
        v_mutation_blocked := TRUE;
    END;
    IF NOT v_mutation_blocked THEN
        RAISE EXCEPTION 'FAIL: UPDATE on audit_logs was NOT blocked!';
    END IF;

    -- Test 4: audit_logs DELETE is rejected
    v_mutation_blocked := FALSE;
    BEGIN
        DELETE FROM audit_logs;
    EXCEPTION WHEN OTHERS THEN
        v_mutation_blocked := TRUE;
    END;
    IF NOT v_mutation_blocked THEN
        RAISE EXCEPTION 'FAIL: DELETE on audit_logs was NOT blocked!';
    END IF;

    RAISE NOTICE 'PASS: All PostgreSQL RLS isolation and audit_logs immutability checks succeeded.';
END
$$;

ROLLBACK;
