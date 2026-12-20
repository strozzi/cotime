import React, { useState } from "react";
import { CheckCircleIcon, StaffAvatar } from "../components/Icons";
import {
  SHIFT_META,
  type DayKey,
  type ShiftCode,
  type StaffMember,
  type WeeklyShiftsMap,
} from "../data/types";

interface ShiftPlannerScreenProps {
  staff: StaffMember[];
  shifts: WeeklyShiftsMap;
  canEdit: boolean;
  onChangeShift: (staffId: string, day: DayKey, nextShift: ShiftCode) => void;
}

const DAYS: { key: DayKey; label: string; date: string }[] = [
  { key: "mo", label: "Mo", date: "16. Dez" },
  { key: "di", label: "Di", date: "17. Dez" },
  { key: "mi", label: "Mi", date: "18. Dez" },
  { key: "do", label: "Do", date: "19. Dez" },
  { key: "fr", label: "Fr", date: "20. Dez" },
];

const SHIFT_CYCLE: ShiftCode[] = ["frueh", "spaet", "urlaub", "berufsschule", "frei"];

export function ShiftPlannerScreen({
  staff,
  shifts,
  canEdit,
  onChangeShift,
}: ShiftPlannerScreenProps): React.ReactElement {
  const [published, setPublished] = useState(false);

  function handleCycleShift(staffId: string, day: DayKey, current: ShiftCode): void {
    if (!canEdit) return;
    const idx = SHIFT_CYCLE.indexOf(current);
    const next: ShiftCode = SHIFT_CYCLE[(idx + 1) % SHIFT_CYCLE.length] ?? "frei";
    onChangeShift(staffId, day, next);
    setPublished(false);
  }

  function handlePublish(): void {
    setPublished(true);
    window.setTimeout(() => setPublished(false), 4000);
  }

  return (
    <div className="space-y-5 animate-gentle">
      {/* Header bar */}
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink-primary">
              Dienstplan · KW 51
            </h1>
            <span className="rounded-full bg-sage-soft px-3 py-1 text-xs font-semibold text-sage inline-flex items-center gap-1">
              <CheckCircleIcon className="w-3.5 h-3.5" />
              ArbZG geprüft
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            16. – 20. Dezember 2026 ·{" "}
            {canEdit
              ? "Tippe auf eine Schicht, um sie einfach zu wechseln"
              : "Dein aktueller Praxis-Wochenplan"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(31,45,40,0.1)] bg-surface px-4 py-2 text-xs font-semibold text-ink-primary">
            <span>16. – 20. Dez 2026</span>
          </div>
          {canEdit && (
            <button
              id="btn-publish-plan"
              type="button"
              onClick={handlePublish}
              className="spa-pill-primary py-2.5 px-5 text-xs sm:text-sm"
            >
              {published ? "Plan veröffentlicht ✓" : "Plan veröffentlichen"}
            </button>
          )}
        </div>
      </header>

      {/* Legend pills */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(["frueh", "spaet", "urlaub", "berufsschule"] as ShiftCode[]).map((code) => (
          <span
            key={code}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold ${SHIFT_META[code].bg} ${SHIFT_META[code].ink}`}
          >
            {SHIFT_META[code].label}
            {SHIFT_META[code].time ? ` (${SHIFT_META[code].time})` : ""}
          </span>
        ))}
      </div>

      {/* Airy weekly matrix */}
      <section className="spa-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[rgba(31,45,40,0.07)] bg-canvas/70">
                <th className="py-4 pl-6 pr-4 text-xs font-semibold text-ink-secondary w-56">
                  Mitarbeiterin
                </th>
                {DAYS.map((day) => (
                  <th key={day.key} className="px-3 py-4 text-center">
                    <div className="text-sm font-bold text-ink-primary">{day.label}</div>
                    <div className="text-[11px] font-medium text-ink-muted">{day.date}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(31,45,40,0.06)]">
              {staff.map((member) => {
                const row = shifts[member.id];
                return (
                  <tr key={member.id} className="hover:bg-canvas/40 transition-colors">
                    <td className="py-4 pl-6 pr-4">
                      <div className="flex items-center gap-3">
                        <StaffAvatar initials={member.initials} tone={member.avatarTone} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink-primary">
                            {member.name}
                          </p>
                          <p className="truncate text-xs text-ink-secondary">{member.roleLabel}</p>
                        </div>
                      </div>
                    </td>
                    {DAYS.map((day) => {
                      const code: ShiftCode = row?.[day.key] ?? "frei";
                      const meta = SHIFT_META[code];
                      return (
                        <td key={day.key} className="px-2.5 py-3 text-center">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => handleCycleShift(member.id, day.key, code)}
                            title={canEdit ? "Klicken zum Wechseln" : meta.label}
                            className={`w-full rounded-chip px-2.5 py-2.5 text-xs font-semibold transition-all ${meta.bg} ${meta.ink} ${
                              canEdit ? "hover:brightness-95 active:scale-[0.98] cursor-pointer" : "cursor-default"
                            }`}
                          >
                            {meta.short}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}

              {/* Coverage summary row */}
              <tr className="bg-canvas/60">
                <td className="py-4 pl-6 pr-4 text-xs font-bold text-ink-primary">
                  Besetzung & Abdeckung
                </td>
                {DAYS.map((day) => {
                  const staffedCount = staff.filter((m) => {
                    const code = shifts[m.id]?.[day.key] ?? "frei";
                    return SHIFT_META[code].countsAsStaffed;
                  }).length;
                  const ok = staffedCount >= 3;
                  return (
                    <td key={day.key} className="px-2.5 py-3.5 text-center">
                      <span
                        className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                          ok ? "bg-sage-soft text-sage" : "bg-peach-soft text-peach-deep"
                        }`}
                      >
                        Besetzung: {staffedCount}/4 {ok ? "✓" : "!"}
                      </span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
