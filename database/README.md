# ArbeitsZeit — PostgreSQL Database (`database/`)

Canonical PostgreSQL 16+ schema, seed data, and security verification scripts for **ArbeitsZeit** (v1 scope: **A1–A4** + **D1–D4**).

## Files

| File | Purpose |
|---|---|
| [`001_create_schema.sql`](./001_create_schema.sql) | Full PostgreSQL 16+ DDL: extensions, `arbeitszeit_app` role (`NOBYPASSRLS`), 11 multi-tenant tables, composite tenant FKs, composite indexes leading on `practice_id`, `updated_at_utc` triggers, immutable `audit_logs` trigger + revokes, Row-Level Security (RLS) policies, and `v_employee_leave_balance` view. |
| [`002_seed_nrw_dev.sql`](./002_seed_nrw_dev.sql) | Idempotent local/dev seed: sample NRW practice (`Praxis am Lindenpark`), 5 default German medical practice employee types, 4 Fresh Botanical shift templates, and 2026–2027 NRW statutory holidays (11 days) + optional 24.12/31.12 half-days. |
| [`verify_rls_and_immutability.sql`](./verify_rls_and_immutability.sql) | Transaction-rolled-back verification script proving fail-closed RLS, cross-tenant isolation, and `audit_logs` immutability. |

## Core Multi-Tenant & DSGVO Rules

1. **Tenant Context per Transaction:** Every backend request MUST execute:
   ```sql
   SELECT set_config('app.current_practice_id', '<practice-uuid>', true);
   ```
   inside a transaction while connected as a non-superuser role inheriting `arbeitszeit_app`.
2. **Fail-Closed RLS:** If `app.current_practice_id` is unset or empty, `app_current_practice_id()` returns `NULL` and queries return 0 rows.
3. **UTC Everywhere:** All `*_utc` columns use `TIMESTAMPTZ` in UTC. Conversion to `Europe/Berlin` happens strictly at display/grouping time.
4. **DSGVO-Safe eAU (`eau_absences`):** Only `start_date`, `end_date`, and `eau_status` (`reported` / `eau_retrieved`) are stored — never diagnoses, symptoms, or ICD-10 codes.
5. **Immutable Audit Trail (`audit_logs`):** Protected by both `BEFORE UPDATE OR DELETE` trigger (`prevent_audit_log_mutation()`) and `REVOKE UPDATE, DELETE, TRUNCATE` on `arbeitszeit_app`.

## Quick Start (Local / Docker)

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/001_create_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/002_seed_nrw_dev.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/verify_rls_and_immutability.sql
```
