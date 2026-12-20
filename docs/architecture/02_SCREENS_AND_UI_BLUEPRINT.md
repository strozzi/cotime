# 02 · ArbeitsZeit — Screens & UI Functional Blueprint

> **Design System:** **Fresh Botanical Clinical-Spa** (`docs/design/DESIGN_SYSTEM.md`, `docs/design/tokens.json`)
> - **Palette:** Porcelain Canvas `#F7F9F7`, Pure White Cards `#FFFFFF` (`20px` radius), Deep Eucalyptus Sage `#3A6B5C` (soft `#E8F2EE`), Warm Apricot Peach `#E8927C` (soft `#FDEEE8`), Sky Mist `#EAF1F5` (holidays/vacation), Sand `#F6F1E7` (Berufsschule).
> - **UI Language:** Natural, warm everyday German (`de-DE`).
> - **Device Strategy:** Mobile-first PWA for MFAs (bottom tab bar) + clean responsive desktop workspace for Praxisleitung (slim left sidebar).

---

## 1. v1 Screens (Approved Scope: A1–A4, D1–D4)

### Screen V1-01 · Login & Multi-Tenant Practice Selector (`D2 / Auth`)
- **Users:** All roles (`Praxisleitung`, `Teamleitung`, `Mitarbeiterin`).
- **UX Flow:** Clean single-card login supporting Email + Passkey/WebAuthn or OIDC SSO (2FA/TOTP optional for staff, enforced for `Praxisleitung`). If a user belongs to multiple practices (e.g., external Praxismanagerin), shows a calm practice-picker card before issuing a tenant-scoped session.
- **OpenAPI:** `POST /api/v1/auth/session` (via OIDC PKCE / BFF), `GET /api/v1/me`.

### Screen V1-02 · Praxisleitung Übersicht / Dashboard (`A1–A4 Summary`)
- **Mockup Reference:** `docs/design/mockups/desktop-manager-dashboard.jpg`
- **Primary Elements:**
  - Warm greeting + live practice pill (`Praxis am Lindenpark · NRW`).
  - 3 calm KPI cards: `Heute eingeplant`, `Offene Urlaubsanträge`, `ArbZG-Check: Alles im grünen Bereich`.
  - Team presence/schedule card for today (`Im Dienst`, `Urlaub`, `eAU`, `Berufsschule`).
  - `Sanfte Hinweise` panel with 1-click vacation approval & coverage warnings.
- **OpenAPI:** `GET /api/v1/dashboard/today`, `POST /api/v1/leave-requests/{id}/decision`.

### Screen V1-03 · Team & Digitale Mitarbeiterakte (`A1`)
- **Mockup Reference:** `docs/design/mockups/mobile-employee-directory.jpg`
- **Primary Elements:**
  - Searchable, filterable staff list (`Alle`, `MFA`, `Auszubildende`, `Minijob`) with soft pastel avatars and `+ Neu` button.
  - Each card shows contract type badge (`Vollzeit MFA`, `Teilzeit MFA`, `Minijob 556 €`), weekly target hours (`38,5 h/Woche`), and annual vacation days (`30 Tage Urlaub`).
  - **Employee Detail / Edit Sheet:** Edit contract type, weekly target hours, monthly Minijob cap flag, annual vacation entitlement, Resturlaub carry-over, start/end date, and role (`Praxisleitung` / `Teamleitung` / `Mitarbeiterin`).
- **OpenAPI:** `GET /api/v1/employees`, `POST /api/v1/employees`, `PATCH /api/v1/employees/{id}`.

### Screen V1-04 · Praxis-Wochenplan & NRW-Feiertage (`A2`)
- **Mockup References:** `docs/design/mockups/mobile-weekly-schedule-nrw.jpg` (Mobile) · `docs/design/mockups/desktop-shift-planner.jpg` (Desktop)
- **Primary Elements:**
  - Week switcher (`< KW 23 >`), toggle `Ganzes Team` / `Meine Schichten`.
  - Automatic **NRW Holiday Banner** in soft sky-mist (`Do, 04. Juni · Fronleichnam (NRW) · Gesetzlicher Feiertag – Praxis geschlossen`).
  - Color-coded shift chips: `Frühdienst` (sage), `Spätdienst` (peach), `Urlaub` (mist), `Berufsschule` (sand), `Frei` (muted).
  - Pre-publish validation badge (`ArbZG geprüft ✓`) verifying 10h daily cap, 11h rest between shifts, Azubi <18y rules, and minimum staffing coverage (`Besetzung 4/4 ✓`).
  - `Plan veröffentlichen` locks & notifies team.
- **OpenAPI:** `GET /api/v1/schedules/week?isoWeek=2026-W23`, `PUT /api/v1/schedules/shifts/{id}`, `POST /api/v1/schedules/week/{isoWeek}/publish`.

### Screen V1-05 · Mein Urlaub & Urlaubsantrag (`A3 — Staff`)
- **Mockup Reference:** `docs/design/mockups/mobile-vacation-request.jpg`
- **Primary Elements:**
  - Circular balance ring (`14 Tage übrig`) + `Jahresurlaub`, `Genommen`, `Geplant`, and `Resturlaub` (expires 31. März).
  - Interactive monthly calendar highlighting weekends & **NRW bank holidays** (automatically excluded from deduction) and showing subtle warm-peach dots on team overlap days.
  - 1-tap `Urlaub anfragen (X Arbeitstage)` CTA + status cards (`Wartet`, `Genehmigt`, `Abgelehnt`).
- **OpenAPI:** `GET /api/v1/employees/{id}/leave-balance?year=2026`, `POST /api/v1/leave-requests`.

### Screen V1-06 · Urlaubs-Konfiguration & Freigaben (`A3 — Manager`)
- **Mockup Reference:** `docs/design/mockups/mobile-vacation-config-approval.jpg`
- **Primary Elements:**
  - Pending vacation queue showing NRW-adjusted workdays + live staffing coverage indicator (`Besetzung 4/4 gesichert ✓`) + `Ablehnen` / `Genehmigen` buttons.
  - Per-employee vacation entitlement configurator: `− 30 Tage +` stepper, `Anteilig bei Teilzeit berechnen` toggle, `NRW-Feiertage automatisch ausnehmen` toggle, `Resturlaub gültig bis: 31. März`.
- **OpenAPI:** `PATCH /api/v1/employees/{id}/leave-entitlement`, `POST /api/v1/leave-requests/{id}/decision`.

### Screen V1-07 · eAU-Krankmeldung (`A4`)
- **Mockup Reference:** `docs/design/mockups/mobile-eau-handover.jpg` *(top section for v1; Praxis-Notizen bottom section activates in Phase 2 / B4)*
- **Primary Elements:**
  - Clean date-range picker (`Von` → `Bis`) and `eAU-Status` (`Gemeldet`, `eAU bei Krankenkasse abgerufen`).
  - Prominent soft-sage DSGVO Shield Box: `"DSGVO-Schutz: Es werden nur Zeitraum & Status gespeichert – niemals Diagnosen."`
  - Instant notification toggle to alert `Praxisleitung` for shift cover.
- **OpenAPI:** `POST /api/v1/absences/eau`, `GET /api/v1/absences/eau`.

### Screen V1-08 · Datenschutz, Mandant & Audit Center (`D1–D4`)
- **Users:** `Praxisleitung` only.
- **Layout Specification (Fresh Botanical Clinical-Spa):**
  - **Top Shield Card (Soft Sage):** `Mandantentrennung aktiv ✓` — displays Practice Tenant ID, `Datenbank-Isolation (PostgreSQL RLS)`, `Hosting Deutschland (Frankfurt)`, `Zero Tracking`.
  - **AVV & TOMs Card (Art. 28 DSGVO):** 1-click download of the practice's signed Data Processing Agreement PDF.
  - **Auskunftsexport Card (Art. 15 DSGVO):** Select an employee → `DSGVO-Datenexport (JSON/PDF)` downloads all personal records stored for that employee.
  - **Löschkonzept Card (Art. 17 DSGVO):** Shows active retention timers for departed staff and allows 1-click anonymization/deletion once statutory periods expire.
  - **Unveränderliches Audit-Log:** Filterable read-only timeline showing every HR/schedule edit (`Wer`, `Wann (Europe/Berlin)`, `Was`, `Begründung`).
- **OpenAPI:** `GET /api/v1/gdpr/avv`, `POST /api/v1/gdpr/employees/{id}/export`, `POST /api/v1/gdpr/employees/{id}/erase`, `GET /api/v1/audit-logs`.

---

## 2. Recorded Future Screens (Phase 2 & 3 — Mockups Already Prepared)

| Future Feature | Ready Mockup File | Notes |
|---|---|---|
| **B3 · Schichttausch** | `docs/design/mockups/mobile-shift-swap.jpg` | Peer-to-peer swap with live ArbZG 11h-rest & weekly-hour filter |
| **B4 · Praxis-Notizen** | `docs/design/mockups/mobile-eau-handover.jpg` | Daily shift handover notes (no patient PII) |
| **C1 · Live Stempeluhr** | `docs/design/mockups/mobile-clock-in.jpg` | 1-tap Clock In / Break / Out + break nudges |
| **C1 · Revisionssicheres Zeitregister** | `docs/design/mockups/mobile-time-register.jpg` | Daily verified log, Soll vs. Ist, 1-tap monthly confirmation |
| **C1 / B6 · Profil & ArbZG-Schutz** | `docs/design/mockups/mobile-profile-compliance.jpg` | 24-week average, overtime/Minijob guard, DATEV/PDF share |
