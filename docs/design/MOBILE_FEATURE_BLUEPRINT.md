# ArbeitsZeit — Mobile-First Feature Blueprint & Competitor Strategy (NRW)

> **Scope:** Complete user-facing mobile UI specification (8 screens) for German medical practices starting in **Nordrhein-Westfalen (NRW)**, covering v1 legal time tracking & compliant register, weekly schedules & configurable vacation, Phase 2 peer-to-peer shift swapping, and market-leading competitor features.

---

## 1. Release Roadmap & Screen Map

| # | Screen | Release | Mockup File | Primary User |
|---|---|---|---|---|
| 1 | **Stempeluhr & Pausen-Begleiter** | **v1 Core** | `mockups/mobile-clock-in.jpg` | MFA / Staff |
| 2 | **Zeitkonto & Revisionssicheres Register** | **v1 Core** | `mockups/mobile-time-register.jpg` | MFA / Praxisleitung |
| 3 | **Praxis-Wochenplan & NRW-Feiertage** | **v1 Core** | `mockups/mobile-weekly-schedule-nrw.jpg` | MFA / Team |
| 4 | **Mein Urlaub & Antrag** | **v1 Core** | `mockups/mobile-vacation-request.jpg` | MFA / Staff |
| 5 | **Urlaubs-Konfiguration & Freigabe** | **v1 Core** | `mockups/mobile-vacation-config-approval.jpg` | Praxisleitung |
| 6 | **Schichttausch mit Kolleginnen** | **v1.5 / Phase 2** | `mockups/mobile-shift-swap.jpg` | MFA Peer-to-Peer |
| 7 | **eAU-Krankmeldung & Praxis-Notizen** | **Competitor Edge** | `mockups/mobile-eau-handover.jpg` | MFA / Team |
| 8 | **Mein Profil, Vertrag & ArbZG-Schutz** | **v1 Core + Edge** | `mockups/mobile-profile-compliance.jpg` | MFA / Staff |

---

## 2. NRW Statutory Holidays (11 Gesetzliche Feiertage in Nordrhein-Westfalen)

Automatically excluded from vacation day deductions and highlighted in soft sky-mist (`#EAF1F5`) on the weekly schedule & vacation calendar:
1. **Neujahr** (1. Januar)
2. **Karfreitag** (beweglich)
3. **Ostermontag** (beweglich)
4. **Tag der Arbeit** (1. Mai)
5. **Christi Himmelfahrt** (beweglich)
6. **Pfingstmontag** (beweglich)
7. **Fronleichnam** (NRW-spezifisch, beweglich)
8. **Tag der Deutschen Einheit** (3. Oktober)
9. **Allerheiligen** (1. November, NRW-spezifisch)
10. **1. Weihnachtstag** (25. Dezember)
11. **2. Weihnachtstag** (26. Dezember)

*(Optional practice-level half-day rules: Heiligabend 24.12. & Silvester 31.12. = 0,5 Urlaubstag, configurable in practice settings.)*

---

## 3. German Compliance & Stable Time Register (ArbZG + BAG Zeiterfassungspflicht)

- **Daily & Weekly Soll/Ist:** Each employee has configurable contractual weekly hours (e.g., 38.5h Vollzeit MFA, 25h Teilzeit, Minijob 556 €, Azubi <18y). Monthly Soll is computed dynamically from NRW working days.
- **ArbZG §3 (Max Hours):** 8h soft limit, 10h hard ceiling, rolling 24-week average ≤ 8h/day. Azubi <18y capped at 8.0h/day (JArbSchG).
- **ArbZG §4 (Breaks):** Proactive gentle nudge at 5h45m worked; ≥30 min required after 6h; ≥45 min required after 9h; minimum split block 15 min. Azubi <18y: ≥30 min after 4.5h, ≥60 min after 6h.
- **ArbZG §5 (Rest):** ≥11.0h uninterrupted rest between shifts — automatically enforced in both the weekly schedule and peer-to-peer shift swaps.
- **Tamper-Evident Time Register (`Revisionssicheres Register`):**
  - Append-only UTC timestamps (`TIMESTAMPTZ`), displayed in `Europe/Berlin`.
  - Every manual correction requires a mandatory reason + manager approval and creates an immutable `audit_logs` entry.
  - 1-tap monthly confirmation (`Monat bestätigen & PDF-Nachweis`) locks the month and produces a Steuerberater/DATEV-ready export.

---

## 4. Competitor Benchmark & Suggested Value-Add Features

Based on leading German workforce & medical-practice tools (**Crewmeister, Papershift, Clockodo, Personio, MEP24, Shyftplan**):

| Competitor Inspiration | Feature in ArbeitsZeit | Why It Wins for Female-Led Medical Practices |
|---|---|---|
| **Clockodo / Crewmeister** | **1-Tap Monthly Sign-Off & PDF/DATEV Nachweis** | Eliminates paper timesheets & month-end chasing for the Steuerberater. |
| **Papershift / Planday** | **ArbZG-Safe Peer Shift Swap (`Schichttausch`)** | Only suggests colleagues who pass the 11h rest & weekly hour checks — zero WhatsApp chaos! |
| **Personio** | **DSGVO-Safe eAU Flow** | 2-tap sick-leave notice with explicit `"Niemals Diagnosen"` shield; instantly alerts Praxisleitung for cover. |
| **Shyftplan / Crewmeister** | **Daily `Praxis-Notizen` Handover Board** | Replaces sticky notes at reception (vaccine deliveries, lab pickup) without storing patient PII. |
| **MEP24 / Specialist HR** | **Personal `ArbZG-Schutz` & Überstunden-Ampel** | Gives every MFA transparent, non-intimidating visibility into her own overtime, Minijob 556 € cap, and rest-time protection. |
| **Bonus Idea (v2)** | **Offene Schichten ("Wer kann einspringen?")** | When an eAU is reported, Praxisleitung taps once to offer the open shift to eligible Teilzeit/Minijob colleagues as a calm push notification. |
