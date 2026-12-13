# T-002 Prisma schema for core tables
Models: practices, locations, employee_types, employees, time_entries, break_entries, shift_plans, leave_requests, public_holidays, compliance_alerts, audit_logs.
## Tasks
- `practice_id UUID` on every business table (indexed first in composite indexes).
- All timestamps `@db.Timestamptz`, stored UTC.
- leave_requests: type/status/dates only — NO diagnosis fields (AU).
- audit_logs: immutable (SQL migration revoking UPDATE/DELETE or trigger); fields: actor, entity, before/after JSON, reason (required), approver.
- employee_types: configurable weekly hours, monthly earnings cap, minor flag, Berufsschule credit, notdienst flag.
- Initial migration on Neon dev branch; seed 5 default employee types.
## Acceptance
- [ ] `prisma migrate dev` succeeds on Neon
- [ ] Test proves audit_logs UPDATE/DELETE is rejected
