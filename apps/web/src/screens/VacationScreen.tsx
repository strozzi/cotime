import React, { useState } from "react";
import { CheckCircleIcon, LeafIcon } from "../components/Icons";
import type { LeaveBalance, LeaveCategory, LeaveRequest } from "../data/types";

interface VacationScreenProps {
  balance: LeaveBalance;
  requests: LeaveRequest[];
  isManager: boolean;
  currentStaffId: string;
  currentStaffName: string;
  onCreateRequest: (req: {
    category: LeaveCategory;
    startDateIso: string;
    endDateIso: string;
    workDays: number;
    label: string;
    hasOverlapWarning: boolean;
  }) => void;
  onApprove: (id: string) => void;
  onDecline: (id: string) => void;
}

// December 2026 starts on Tuesday (offset = 1 for Mo-based calendar)
const DEC_2026_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const HOLIDAY_DAYS = new Set([25, 26]); // 1. & 2. Weihnachtstag
const OVERLAP_DAYS = new Set([18, 19, 28, 29, 30]);

function isWeekendDec2026(day: number): boolean {
  // Dec 1, 2026 is Tuesday (index 1 in Mo=0..So=6)
  const weekday = (day + 0) % 7; // day=1 -> 1 (Tue), day=5 -> 5 (Sat), day=6 -> 6 (Sun)
  return weekday === 5 || weekday === 6;
}

function countWorkDaysDec2026(start: number, end: number): number {
  let count = 0;
  for (let d = start; d <= end; d += 1) {
    if (!isWeekendDec2026(d) && !HOLIDAY_DAYS.has(d)) {
      count += 1;
    }
  }
  return count;
}

export function VacationScreen({
  balance,
  requests,
  isManager,
  currentStaffId,
  onCreateRequest,
  onApprove,
  onDecline,
}: VacationScreenProps): React.ReactElement {
  const [rangeStart, setRangeStart] = useState<number>(28);
  const [rangeEnd, setRangeEnd] = useState<number>(30);
  const [category, setCategory] = useState<LeaveCategory>("urlaub");
  const [note, setNote] = useState<string>("");
  const [justSubmitted, setJustSubmitted] = useState(false);

  const selectedWorkDays = countWorkDaysDec2026(rangeStart, rangeEnd);
  const hasOverlap = Array.from(
    { length: rangeEnd - rangeStart + 1 },
    (_, i) => rangeStart + i,
  ).some((d) => OVERLAP_DAYS.has(d));

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const ringRatio = Math.min(1, balance.remainingDays / Math.max(1, balance.annualDays));
  const dashOffset = circumference * (1 - ringRatio);

  function handleDayClick(day: number): void {
    if (rangeStart !== rangeEnd) {
      setRangeStart(day);
      setRangeEnd(day);
      return;
    }
    if (day < rangeStart) {
      setRangeStart(day);
    } else {
      setRangeEnd(day);
    }
  }

  function handleSubmitRequest(): void {
    if (selectedWorkDays <= 0) return;
    const pad = (n: number): string => String(n).padStart(2, "0");
    onCreateRequest({
      category,
      startDateIso: `2026-12-${pad(rangeStart)}`,
      endDateIso: `2026-12-${pad(rangeEnd)}`,
      workDays: selectedWorkDays,
      label:
        note.trim() ||
        (category === "au_krank"
          ? "Krankmeldung (AU)"
          : category === "sonderurlaub"
            ? "Sonderurlaub"
            : "Erholungsurlaub"),
      hasOverlapWarning: hasOverlap,
    });
    setNote("");
    setJustSubmitted(true);
    window.setTimeout(() => setJustSubmitted(false), 3500);
  }

  const visibleRequests = isManager
    ? requests
    : requests.filter((r) => r.staffId === currentStaffId);

  return (
    <div className="space-y-6 animate-gentle">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink-primary">
            {isManager ? "Urlaub & Team" : "Mein Urlaub"}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Feiertage & Wochenenden werden automatisch nicht abgezogen (BUrIG)
          </p>
        </div>
        <span className="rounded-full bg-sage-soft px-4 py-1.5 text-xs font-semibold text-sage">
          Jahr {balance.year}
        </span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left column: Balance ring + interactive calendar */}
        <div className="lg:col-span-7 space-y-5">
          {/* Balance ring card */}
          <section className="spa-card p-6 flex flex-col sm:flex-row items-center gap-6">
            <div className="relative flex items-center justify-center shrink-0">
              <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90">
                <circle cx="66" cy="66" r={radius} fill="none" stroke="#E8F2EE" strokeWidth="10" />
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="#3A6B5C"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold text-ink-primary tabular-nums">
                  {balance.remainingDays}
                </span>
                <span className="text-[11px] font-medium text-ink-secondary">Tage übrig</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 flex-1 w-full text-center sm:text-left">
              <div>
                <p className="text-xl font-bold text-ink-primary tabular-nums">
                  {balance.annualDays}
                </p>
                <p className="text-xs text-ink-secondary">Jahresurlaub</p>
              </div>
              <div>
                <p className="text-xl font-bold text-ink-primary tabular-nums">
                  {balance.takenDays}
                </p>
                <p className="text-xs text-ink-secondary">Genommen</p>
              </div>
              <div>
                <p className="text-xl font-bold text-ink-primary tabular-nums">
                  {balance.plannedDays}
                </p>
                <p className="text-xs text-ink-secondary">Geplant</p>
              </div>
              <div className="col-span-3 pt-2 border-t border-[rgba(31,45,40,0.07)] text-xs text-ink-secondary">
                Resturlaub aus Vorjahr:{" "}
                <span className="font-semibold text-ink-primary">
                  {balance.carryOverDays} Tage
                </span>{" "}
                (verfällt am 31. März)
              </div>
            </div>
          </section>

          {/* Interactive December 2026 calendar */}
          <section className="spa-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink-primary">Dezember 2026</h2>
                <p className="text-xs text-ink-secondary">
                  Tippe auf Start- und Enddatum für deine Anfrage
                </p>
              </div>
              <div className="inline-flex rounded-full bg-surface-subtle p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setCategory("urlaub")}
                  className={`rounded-full px-3 py-1 transition ${
                    category === "urlaub"
                      ? "bg-surface text-sage shadow-sm"
                      : "text-ink-secondary"
                  }`}
                >
                  Urlaub
                </button>
                <button
                  type="button"
                  onClick={() => setCategory("au_krank")}
                  className={`rounded-full px-3 py-1 transition ${
                    category === "au_krank"
                      ? "bg-surface text-peach-deep shadow-sm"
                      : "text-ink-secondary"
                  }`}
                >
                  AU / Krank
                </button>
              </div>
            </div>

            {category === "au_krank" && (
              <div className="rounded-chip bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
                DSGVO-Schutz: Für Krankmeldungen werden ausschließlich Datum und Status gespeichert — niemals medizinische Diagnosen.
              </div>
            )}

            <div className="grid grid-cols-7 gap-y-2 text-center">
              {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
                <div key={d} className="text-[11px] font-semibold text-ink-muted pb-1">
                  {d}
                </div>
              ))}
              {/* Empty cell because Dec 1, 2026 is Tuesday */}
              <div />
              {DEC_2026_DAYS.map((day) => {
                const inRange = day >= rangeStart && day <= rangeEnd;
                const isStart = day === rangeStart;
                const isEnd = day === rangeEnd;
                const weekend = isWeekendDec2026(day);
                const holiday = HOLIDAY_DAYS.has(day);
                const overlap = OVERLAP_DAYS.has(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleDayClick(day)}
                    className={`relative mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-full text-sm font-semibold tabular-nums transition ${
                      inRange
                        ? "bg-sage text-white shadow-sm"
                        : holiday
                          ? "bg-mist-soft text-mist-ink"
                          : weekend
                            ? "text-ink-muted hover:bg-surface-subtle"
                            : "text-ink-primary hover:bg-sage-soft"
                    } ${isStart || isEnd ? "ring-2 ring-sage/30" : ""}`}
                  >
                    <span>{day}</span>
                    {overlap && (
                      <span
                        className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${
                          inRange ? "bg-peach-soft" : "bg-peach"
                        }`}
                        title="Team-Überschneidung"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-secondary pt-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-peach" />
                Team-Überschneidung
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-mist-ink" />
                Feiertag (25./26. Dez)
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  category === "au_krank"
                    ? "Optional: eAU liegt vor (keine Diagnose)"
                    : "Optional: z. B. Winterurlaub"
                }
                className="flex-1 rounded-full border border-[rgba(31,45,40,0.12)] bg-canvas px-4 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-sage focus:outline-none"
              />
              <button
                id="btn-request-leave"
                type="button"
                disabled={selectedWorkDays === 0}
                onClick={handleSubmitRequest}
                className="spa-pill-primary shrink-0 disabled:opacity-50"
              >
                <LeafIcon className="w-4 h-4" />
                {category === "au_krank"
                  ? `AU melden (${selectedWorkDays} Tage)`
                  : `Urlaub anfragen (${selectedWorkDays} Arbeitstage)`}
              </button>
            </div>

            {justSubmitted && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage">
                <CheckCircleIcon className="w-4 h-4" />
                Antrag gespeichert und an die Praxisleitung übermittelt.
              </p>
            )}
          </section>
        </div>

        {/* Right column: Requests list */}
        <section className="spa-card lg:col-span-5 p-6 h-fit">
          <h2 className="text-base font-bold text-ink-primary mb-1">
            {isManager ? "Anträge im Team" : "Meine Anträge"}
          </h2>
          <p className="text-xs text-ink-secondary mb-5">
            Übersicht aller geplanten und genehmigten Abwesenheiten
          </p>

          <div className="space-y-3">
            {visibleRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-[16px] border border-[rgba(31,45,40,0.08)] bg-canvas/55 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-primary">
                      {isManager ? `${req.staffName} · ` : ""}
                      {req.startDateIso.slice(5)} bis {req.endDateIso.slice(5)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {req.label} · {req.workDays} Arbeitstage
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      req.status === "approved"
                        ? "bg-sage-soft text-sage"
                        : req.status === "declined"
                          ? "bg-surface-subtle text-ink-muted"
                          : "bg-peach-soft text-peach-deep"
                    }`}
                  >
                    {req.status === "approved"
                      ? "Genehmigt"
                      : req.status === "declined"
                        ? "Abgelehnt"
                        : "Wartet"}
                  </span>
                </div>

                {isManager && req.status === "pending" && (
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onDecline(req.id)}
                      className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-subtle"
                    >
                      Ablehnen
                    </button>
                    <button
                      type="button"
                      onClick={() => onApprove(req.id)}
                      className="rounded-full bg-sage px-3.5 py-1 text-xs font-semibold text-white hover:bg-sage-hover"
                    >
                      Genehmigen
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
