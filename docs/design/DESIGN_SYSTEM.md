# ArbeitsZeit — Portable UI & Design System Specification

> **Purpose:** Backend-agnostic UI/UX blueprint for **ArbeitsZeit**, a German medical practice time-tracking, shift planning, and vacation app. Designed so any AI coding assistant, designer, or engineering team can recreate or evolve the interface on **any backend** (NestJS, Supabase, Firebase, PocketBase, Rails, etc.).

---

## 1. Design Philosophy: "Fresh Botanical Clinical-Spa"

Most medical practice HR/time tools feel like intimidating 2005 spreadsheets. Since the majority of daily users in German medical practices are women (MFAs, Praxismanagerinnen, Azubis, Teilzeit/Minijob staff), the product should feel **calm, luminous, effortless, and human** — closer to a refined wellness/lifestyle app than enterprise ERP software.

### Core UX Principles
1. **1-Tap Daily Rituals:** Clocking in, starting a break, or checking today's shift takes a single unmistakable tap — no nested menus.
2. **Gentle Compliance, Never Scary Alarms:** German ArbZG rules (breaks after 6h, 10h cap, 11h rest, Minijob 556 € cap) are communicated as **warm, helpful nudges** ("Pause bald fällig in 1h 27m") rather than harsh red error banners, reserving soft coral-red strictly for genuine statutory blocks.
3. **Dual Mode, One Calm Language:**
   - **Mobile PWA (`Mitarbeiterin`):** Bottom tab bar (`Heute`, `Zeiten`, `Plan`, `Urlaub`). Large tactile circular progress ring, oversized pill buttons, instant vacation balance ring.
   - **Desktop Workspace (`Praxisleitung`):** Slim porcelain sidebar (`Übersicht`, `Stempeluhr`, `Dienstplan`, `Urlaub & Team`, `Berichte`). Airy KPI cards, live presence list, gentle nudge feed, color-coded weekly shift matrix.
4. **Zero-Clutter Visual Hierarchy:** Generous whitespace, soft porcelain `#F7F9F7` canvas, pure white `#FFFFFF` floating cards (`20px` radius), soft hairline borders (`rgba(31,45,40,0.08)`), tabular numerals for all clocks and durations.

---

## 2. Visual Mockup Reference Kit

High-resolution reference screens are stored in `docs/design/mockups/`:

| Screen | Device | File | Key UX Pattern |
|---|---|---|---|
| Staff Clock-In & Daily Ring | Mobile (9:16) | `mockups/mobile-clock-in.jpg` | Circular live shift progress ring, dual pill actions (`Pause starten` / `Ausstempeln`), gentle break nudge, today's shift card |
| Manager Live Overview | Desktop (16:9) | `mockups/desktop-manager-dashboard.jpg` | Greeting + live attendance pill, 3 calm KPI cards, live team status list, gentle compliance & approval nudges |
| Weekly Shift Planner | Desktop (16:9) | `mockups/desktop-shift-planner.jpg` | Airy Mo–Fr grid, pastel shift chips (`Früh` sage, `Spät` peach, `Urlaub` mist, `Berufsschule` sand), coverage row, `ArbZG geprüft ✓` |
| Staff Vacation & Balance | Mobile (9:16) | `mockups/mobile-vacation-request.jpg` | Circular balance ring (`14 Tage übrig`), visual date-range calendar with team overlap dots, 1-tap request CTA |

---

## 3. Color & Typography Tokens

See `docs/design/tokens.json` for machine-readable tokens.

- **Canvas:** `#F7F9F7` (Soft Porcelain)
- **Card Surface:** `#FFFFFF` (Pure White)
- **Primary Brand:** `#3A6B5C` (Deep Eucalyptus Sage) · Soft tint `#E8F2EE`
- **Warm Accent:** `#E8927C` (Warm Apricot Peach) · Soft tint `#FDEEE8` · Accessible ink `#B85C45`
- **Secondary Tints:** Vacation Sky Mist `#EAF1F5` (`#3C6478`), Training Sand `#F6F1E7` (`#8C6A36`)
- **Typography:** `Plus Jakarta Sans` (weights 400–700) with `tabular-nums` for clocks, hours, and balances.

---

## 4. German Copy & Tone Guidelines (`de-DE`)

Use warm, everyday, respectful German — never bureaucratic legalese in primary buttons:
- Greeting: `"Guten Morgen, Lena"` / `"Willkommen zurück, Sabine"`
- Clock actions: `"Einstempeln"`, `"Pause starten"`, `"Pause beenden"`, `"Ausstempeln"`
- Status pills: `"Im Dienst"`, `"In Pause"`, `"Kommt 13:00"`, `"Frei"`, `"Urlaub"`
- Compliance nudges: `"Pause bald fällig"`, `"Alles im grünen Bereich"`, `"ArbZG geprüft"`
- Vacation: `"Tage übrig"`, `"Urlaub anfragen"`, `"Wartet"`, `"Genehmigt"`
- Privacy (DSGVO): Sick leave (`AU`) NEVER displays or asks for a medical diagnosis — dates and status only.

---

## 5. Backend-Agnostic Data Contract

The frontend consumes a clean `PracticeDataAdapter` interface (implemented in `apps/web/src/data/adapter.ts`). Any future backend only needs to implement these 6 operations:

```ts
export interface PracticeDataAdapter {
  getPracticeSummary(): Promise<PracticeSummary>;
  getStaffList(): Promise<StaffMember[]>;
  getClockState(staffId: string): Promise<ClockSession>;
  clockAction(staffId: string, action: "clock_in" | "start_break" | "end_break" | "clock_out"): Promise<ClockSession>;
  getWeeklyShifts(weekIso: string): Promise<WeeklyShiftPlan>;
  updateShiftCell(staffId: string, dayKey: DayKey, shift: ShiftType): Promise<void>;
  getLeaveRequests(): Promise<LeaveRequest[]>;
  createLeaveRequest(req: NewLeaveRequest): Promise<LeaveRequest>;
  decideLeaveRequest(id: string, decision: "approved" | "declined"): Promise<void>;
}
```

All timestamps are exchanged as **ISO-8601 UTC** strings and formatted in `Europe/Berlin` solely at the UI layer. Every entity carries `practiceId: string` for multi-practice readiness.
