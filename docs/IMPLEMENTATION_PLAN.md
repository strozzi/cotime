# ArbeitsZeit – Implementation Plan

German medical practice time-tracking, shift & vacation planning system.

## 1. Scope
- Single-practice MVP (1–3 locations, 5–50 staff). SaaS-ready: `practice_id UUID` on every business table.
- Stack: pnpm + Turborepo monorepo; `apps/web` React/Vite/Tailwind/shadcn (PWA); `apps/api` NestJS + Prisma + Neon Postgres; `packages/shared` (types, zod); `packages/compliance` (pure rule engine).

## 2. Legal rules (Germany)
### ArbZG §3 – Max hours
- 8h/day soft limit; 10.0h/day hard ceiling; Azubi <18y: 8.0h max.
- 24-week rolling average tracker (avg must be ≤ 8h/day).
### ArbZG §4 – Breaks
- >6h → ≥30 min; >9h → ≥45 min. Split break blocks ≥15 min each.
- Proactive alert at 5h45m worked without break.
- Break >90 min → `BREAK_TOO_LONG`, unless split-shift.
- Azubi <18y (JArbSchG): ≥30 min after 4.5h, ≥60 min after 6h.
### ArbZG §5 – Rest
- ≥11.0h uninterrupted between previous `clock_out_utc` and next `clock_in_utc`.
### Holidays & vacation (BUrIG)
- All 16 Bundesländer via `feiertagejs` + `public_holidays` practice override (Mariä Himmelfahrt, Augsburger Friedensfest, 24/31 Dec = 0.5 day).
- Weekends and holidays excluded from vacation deduction.
- Ledger: Carry-Over (Resturlaub, expires 31 March), Annual, Taken, Planned, Remaining.
- Flag staffing overlaps: `UNDERSTAFFED_COVERAGE`.
### Employee types (configurable)
| Type | Rules |
|---|---|
| Vollzeit MFA | 38.5h/week |
| Teilzeit | 25h/week |
| Minijob | 556€ monthly cap; alerts at 85% / 95% |
| Azubi <18y | JArbSchG limits, Berufsschule credit |
| Employed Physician | 40h/week, Notdienst flag |
### DSGVO / Audit
- Timestamps `TIMESTAMPTZ` in UTC; display/group in Europe/Berlin.
- Never store diagnoses for sick leave (AU) – only status/dates.
- Immutable `audit_logs` for all manual time/shift edits: mandatory reason + manager approval. DB-level no UPDATE/DELETE (trigger/revoke).

## 3. Data model
Tables: `practices, locations, employee_types, employees, time_entries, break_entries, shift_plans, leave_requests, public_holidays, compliance_alerts, audit_logs`. All carry `practice_id`; indexes lead with `practice_id`. Alert severities: Red (statutory violation), Amber (soft limit/warning), Blue (info).

## 4. Pages
- `/dashboard` – KPIs, Planned vs Actual bars, Red/Amber/Blue flags, live attendance (60s polling).
- `/time-tracking` – 1-click Clock In/Break/Out, mobile PWA, monthly timesheet, correction requests.
- `/shifts` – weekly matrix, pre-publish ArbZG & coverage validation.
- `/vacations` – team Gantt, overlap warnings, BUrIG ledger.
- `/settings/employee-types`
- `/reports` – monthly lock, PDF and Steuerberater CSV export.
- `/audit`

## 5. Phases
1. **Foundation** (T-001–T-005): monorepo, tooling, Prisma schema, compliance engine, holidays, tenancy/auth skeleton.
2. Time tracking API + UI.
3. Shifts + validation.
4. Vacations + ledger.
5. Dashboard, reports, audit UI.
6. PWA hardening, DSGVO review, deployment (Vercel + Neon).

## 6. Testing
Compliance engine: pure functions, table-driven unit tests with Europe/Berlin DST edge cases (late-March/October). API: integration tests against Neon branch. E2E: Playwright for clock flow.
