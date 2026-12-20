# 01 · ArbeitsZeit — Master Feature Set & Release Roadmap

> **Document Purpose:** Single source of truth for all legal rules and approved product features for **ArbeitsZeit** — a multi-tenant, DSGVO-compliant employee management SaaS for German medical practices (starting in **Nordrhein-Westfalen / NRW**).
>
> **Strategic Direction (v1):** Focus strictly on **Practice Employee Management, Weekly Scheduling, Vacation/Absence, and Multi-Tenant DSGVO Foundation** — *without* live Clock-In/Out in v1. Cleanly separated Frontend PWA (local Tailwind, zero external sources) + **.NET 9** Backend (`Keycloak` OAuth 2.1/OIDC) communicating exclusively over **HTTPS + OpenAPI 3.1**, backed by **PostgreSQL 16+ with Row-Level Security (RLS)**.

---

## 1. Approved v1 Scope (Active Build)

### Group A — Core Employee & Practice Management

| ID | Feature | Detailed Requirements & Legal Rules |
|---|---|---|
| **A1** | **Digitale Mitarbeiterakte (Light)** | Central employee profiles scoped per practice (`practice_id`). Configurable employee contract types: `Vollzeit MFA` (38.5h/wk), `Teilzeit` (e.g., 25h/wk), `Minijob` (556 €/month cap tracking), `Azubi <18 J.` (JArbSchG limits + Berufsschule), `Angestellte Ärztin` (40h/wk). Stores contractual weekly/monthly target hours, start/end dates, configurable annual vacation days, and primary role/team tags. |
| **A2** | **Weekly Practice Schedule (`Wochen- & Dienstplan`)** | Mobile & desktop weekly shift planner (`Mo–Fr` + optional `Sa`). Reusable shift templates (`Frühdienst`, `Spätdienst`, `Sprechstunde`, `Berufsschule`, `Urlaub`, `Frei`). Built-in **NRW Bank Holidays (11 statutory holidays)** plus optional practice half-day rules (`24.12.` / `31.12.` = 0.5 day). Pre-publish **ArbZG validation**: daily soft limit 8h / hard ceiling 10h (Azubi <18y max 8h), ≥11h uninterrupted rest between consecutive shifts, daily minimum staffing coverage check (`UNDERSTAFFED_COVERAGE`). |
| **A3** | **Vacation & Absence Management (`Urlaub & Abwesenheiten`)** | Per-employee configurable annual vacation days (`Urlaubsanspruch`), automatic part-time pro-rata calculation, automatic exclusion of weekends & **NRW statutory holidays** (BUrIG). Full vacation ledger: `Resturlaub` (carry-over expiring 31 March), `Jahresurlaub`, `Genommen`, `Geplant`, `Übrig`. Employee submits 2-tap vacation request; calendar shows subtle team overlap warnings; Praxisleitung approves/declines in 1 tap. |
| **A4** | **eAU Sick-Leave Status (DSGVO-Safe)** | Record sick-leave periods (`start_date`, `end_date`, `status`: reported / eAU confirmed) for schedule cover and payroll readiness. **Hard DSGVO rule:** NEVER collect, store, or display medical diagnoses, symptoms, or Art. 9 health details. |

### Group D — Multi-Tenant & DSGVO Architecture (Mandatory v1 Foundation)

| ID | Feature | Detailed Requirements |
|---|---|---|
| **D1** | **Multi-Customer Database Isolation (PostgreSQL RLS)** | Single PostgreSQL database serving multiple medical practice customers (`tenants`). Every business table includes `practice_id UUID NOT NULL` with composite indexes leading on `practice_id`. **PostgreSQL Row-Level Security (RLS)** enforces `practice_id = current_setting('app.current_practice_id')::uuid` on every transaction so application bugs cannot leak data across practices. |
| **D2** | **Strict Role-Based Access (`Mandantentrennung`)** | Per-practice roles: `Praxisleitung` (full practice HR & settings), `Teamleitung` (schedules & approvals), `Mitarbeiterin` (own profile, own requests, team schedule view only). Platform `Super-Admin` manages practice onboarding/billing **without** default access to personal employee records (per German *Orientierungshilfe Mandantenfähigkeit*). |
| **D3** | **Built-In DSGVO Self-Service** | Per-practice **AVV (Art. 28 DSGVO)** & TOMs PDF download; **1-click Employee Data Export (Art. 15 Auskunftsrecht)** in JSON/PDF; **Automated Retention & Deletion (`Löschkonzept`, Art. 17)** for departed staff & offboarded practices; **Immutable Audit Log (`audit_logs`)** with DB-level `REVOKE UPDATE, DELETE` recording all HR/schedule changes with timestamp, actor, and mandatory reason. |
| **D4** | **EU/Germany Hosting & Privacy by Design** | Hosting strictly in Germany/EU (Frankfurt/Nürnberg), HTTPS / TLS 1.3 everywhere, AES-256 encryption at rest, zero third-party ad/analytics trackers, UTC (`TIMESTAMPTZ`) storage with `Europe/Berlin` display only, and UI/schema guardrails prohibiting patient data or medical diagnoses. |

---

## 2. German Labor Law Compliance Rules

All German legal compliance rules live in a dedicated, pure, unit-tested **Compliance Engine** (implemented in the backend domain layer with table-driven unit tests covering `Europe/Berlin` DST transitions):

- **ArbZG §3 (Max Hours):** 8h/day soft limit, 10.0h/day hard ceiling, 24-week rolling average ≤ 8h/day. Azubi <18y (JArbSchG): 8.0h/day max.
- **ArbZG §4 (Breaks — planned in v1 schedules, live in v2):** >6h → ≥30 min; >9h → ≥45 min; split blocks ≥15 min; Azubi <18y: ≥30 min after 4.5h, ≥60 min after 6h.
- **ArbZG §5 (Rest):** ≥11.0h uninterrupted rest between shifts.
- **NRW Statutory Holidays (11 days):** Neujahr (01.01), Karfreitag, Ostermontag, Tag der Arbeit (01.05), Christi Himmelfahrt, Pfingstmontag, **Fronleichnam (NRW)**, Tag der Deutschen Einheit (03.10), **Allerheiligen (01.11, NRW)**, 1. Weihnachtstag (25.12), 2. Weihnachtstag (26.12). Architecture supports all 16 German Bundesländer via `bundesland_code`.
- **Minijob Guardrail:** 556 €/month cap with proactive alerts at 85% and 95%.

---

## 3. Recorded Future Versions (Backlog — Out of Scope for v1)

### Phase 2 — Practice Collaboration & Compliance Add-Ons (Group B)

| ID | Feature | Value Proposition |
|---|---|---|
| **B1** | **Pflichtunterweisungen & Nachweis-Fristenwächter** | Track expiry dates & verification status for *Praxisbegehung* requirements: Masernschutz (§ 20 IfSG), annual Hygiene / Datenschutz / Biostoffe / Arbeitsschutz briefings, Strahlenschutz / Röntgenschein (1y & 5y), Erste-Hilfe. Automated 30/60-day reminders. |
| **B2** | **Qualifikations- & Vertretungsmatrix** | Skill tags (`Anmeldung`, `Labor`, `Röntgen`, `EKG`, `Abrechnung`, `Impfen`) ensuring every shift covers required practice qualifications. |
| **B3** | **Peer-to-Peer Shift Swap (`Schichttausch`) & Open Shift Cover** | Employees propose shift swaps or claim open shifts in-app with automatic ArbZG 11h-rest & weekly-hour checks — eliminates illegal WhatsApp groups. |
| **B4** | **Praxis-Notizen (Daily Handover Board)** | Operational shift notes (vaccine deliveries, lab pickup) replacing reception sticky notes with zero patient PII. |
| **B5** | **MFA & Azubi Onboarding / Offboarding Checklists** | Guided task lists for new hires and departures (`Schweigepflicht`, `Masernschutz`, keys, PVS accounts). |
| **B6** | **Steuerberater / DATEV Monthly Export** | 1-click CSV/PDF monthly summary of planned/actual hours, vacation, eAU periods, and Minijob status for payroll. |

### Phase 3 — Live Time Tracking & Enterprise Scaling (Group C)

| ID | Feature | Value Proposition |
|---|---|---|
| **C1** | **Live Clock-In / Break / Out & Revisionssicheres Zeitregister** | 1-tap mobile PWA & terminal time tracking, live break nudges (5h45m), tamper-evident daily time register, 1-tap monthly employee confirmation & PDF-Nachweis (BAG/EuGH Zeiterfassungspflicht). |
| **C2** | **Multi-Location / BAG / MVZ Support** | Manage multiple branches/locations under one practice tenant with cross-location floating staff scheduling. |
| **C3** | **Document Vault & Digital Signatures** | Encrypted storage for signed `Schweigepflichtserklärungen`, contracts, and training certificates. |
