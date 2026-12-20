# Master AI Prompt — Reuse ArbeitsZeit UI Anywhere

Copy-paste this prompt (together with `tokens.json` and the images in `docs/design/mockups/`) into any AI tool (Claude, Cursor, v0, Lovable, Bolt, Gemini) to rebuild or extend the ArbeitsZeit interface on any frontend or backend stack.

---

```text
You are designing and building the UI for "ArbeitsZeit", a German medical practice time-tracking, shift planning, and vacation app used primarily by female medical assistants (MFAs) and practice managers.

VISUAL DIRECTION ("Fresh Botanical Clinical-Spa"):
- Luminous, ultra-calm, airy, and inviting — like a modern wellness/lifestyle app, never an intimidating enterprise spreadsheet.
- Palette:
  - Canvas: #F7F9F7 (soft porcelain)
  - Cards: #FFFFFF with 20px border-radius and 1px solid rgba(31,45,40,0.08)
  - Primary Brand: #3A6B5C (deep eucalyptus sage) with soft tint #E8F2EE
  - Warm Accent: #E8927C (apricot peach) with soft tint #FDEEE8 and accessible text #B85C45
  - Vacation tint: #EAF1F5 (#3C6478 text); Training/Berufsschule tint: #F6F1E7 (#8C6A36 text)
  - Primary Ink: #1F2D28; Secondary Ink: #556660; Muted: #82928C
- Typography: Plus Jakarta Sans (400–700), tabular-nums for all times and counters.
- UI Language: Natural, warm everyday German (de-DE): "Einstempeln", "Pause starten", "Ausstempeln", "Dienstplan", "Mein Urlaub", "Alles im grünen Bereich".

UX & ARCHITECTURE REQUIREMENTS:
1. Dual experience:
   - Mobile PWA view (bottom tab bar: Heute, Zeiten, Plan, Urlaub) centered on 1-tap Clock In / Break / Out with a circular live progress ring and gentle ArbZG break nudges.
   - Desktop Manager view (slim left sidebar: Übersicht, Stempeluhr, Dienstplan, Urlaub & Team, Berichte) with 3 calm KPI cards, live team attendance, gentle compliance & approval nudges, and an interactive pastel-coded weekly shift matrix.
2. German legal compliance (ArbZG & BUrIG) presented warmly:
   - Proactive break nudge before 6h worked; 10h daily ceiling; 11h rest between shifts; Minijob 556 € progress; Azubi <18y JArbSchG rules.
   - Never collect or display medical diagnoses for sick leave (AU) — dates/status only.
   - Manual time corrections require a reason and manager approval.
3. Keep the UI strictly decoupled from the backend via a clean PracticeDataAdapter interface so any backend (Supabase, Firebase, NestJS, PocketBase, etc.) can be swapped in without rewriting components.
```
