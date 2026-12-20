import React, { useState } from "react";
import { CoffeeIcon, CalendarIcon, CheckCircleIcon } from "../components/Icons";
import {
  formatBerlinTime,
  formatDurationHM,
  formatDurationHMS,
  type ClockSession,
} from "../data/types";

interface ClockInScreenProps {
  staffFirstName: string;
  locationName: string;
  session: ClockSession;
  liveWorkSeconds: number;
  liveBreakSeconds: number;
  onClockIn: () => void;
  onToggleBreak: () => void;
  onClockOut: () => void;
  onSubmitCorrection: (summary: string, reason: string) => void;
}

export function ClockInScreen({
  staffFirstName,
  locationName,
  session,
  liveWorkSeconds,
  liveBreakSeconds,
  onClockIn,
  onToggleBreak,
  onClockOut,
  onSubmitCorrection,
}: ClockInScreenProps): React.ReactElement {
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionTime, setCorrectionTime] = useState("07:30");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionSent, setCorrectionSent] = useState(false);

  const targetShiftSeconds = 8 * 3600;
  const progress = Math.min(1, liveWorkSeconds / targetShiftSeconds);
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  // ArbZG §4: proactive break nudge before 6h (360 min) without break
  const minutesUntilBreakDue = Math.max(0, 345 - Math.floor(liveWorkSeconds / 60));
  const breakDueHours = Math.floor(minutesUntilBreakDue / 60);
  const breakDueMins = minutesUntilBreakDue % 60;
  const needsBreakSoon =
    session.status === "working" && liveBreakSeconds < 15 * 60 && liveWorkSeconds < 6 * 3600;
  const breakOverdue =
    session.status === "working" && liveBreakSeconds < 30 * 60 && liveWorkSeconds >= 6 * 3600;

  function handleCorrectionSubmit(e: React.FormEvent): void {
    e.preventDefault();
    if (!correctionReason.trim()) return;
    onSubmitCorrection(`Korrekturwunsch Arbeitsbeginn: ${correctionTime} Uhr`, correctionReason.trim());
    setCorrectionReason("");
    setCorrectionOpen(false);
    setCorrectionSent(true);
    window.setTimeout(() => setCorrectionSent(false), 3500);
  }

  return (
    <div className="mx-auto max-w-xl space-y-5 animate-gentle">
      {/* Warm personal greeting */}
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink-primary">
            Guten Morgen, {staffFirstName}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Donnerstag, 19. Dez · {locationName}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            session.status === "working"
              ? "bg-sage-soft text-sage"
              : session.status === "on_break"
                ? "bg-peach-soft text-peach-deep"
                : "bg-surface-subtle text-ink-secondary"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              session.status === "working"
                ? "bg-sage"
                : session.status === "on_break"
                  ? "bg-peach"
                  : "bg-ink-muted"
            }`}
          />
          {session.status === "working"
            ? "Im Dienst"
            : session.status === "on_break"
              ? "In Pause"
              : "Nicht eingestempelt"}
        </span>
      </header>

      {/* Main tactile clock-in card */}
      <section className="spa-card overflow-hidden">
        <div className="flex items-center justify-between bg-sage-soft/65 px-5 py-3 border-b border-[rgba(31,45,40,0.06)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <span className="h-2 w-2 rounded-full bg-sage" />
            Zeiterfassung
          </div>
          <button
            type="button"
            onClick={() => setCorrectionOpen(true)}
            className="text-xs font-semibold text-sage hover:underline"
          >
            Korrektur anfragen
          </button>
        </div>

        <div className="flex flex-col items-center px-6 py-8">
          {/* Circular shift progress ring */}
          <div className="relative flex items-center justify-center">
            <svg width="204" height="204" viewBox="0 0 204 204" className="-rotate-90">
              <circle
                cx="102"
                cy="102"
                r={radius}
                fill="none"
                stroke="#E8F2EE"
                strokeWidth="12"
              />
              <circle
                cx="102"
                cy="102"
                r={radius}
                fill="none"
                stroke={session.status === "on_break" ? "#E8927C" : "#3A6B5C"}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[2.65rem] font-bold leading-none tracking-tight text-ink-primary tabular-nums">
                {formatDurationHM(liveWorkSeconds)}
              </span>
              <span className="mt-1.5 text-xs font-medium text-ink-secondary">
                {session.status === "on_break"
                  ? `Pause läuft · ${formatDurationHMS(liveBreakSeconds)}`
                  : "Stunden gearbeitet"}
              </span>
              <span className="mt-1 text-[11px] text-ink-muted tabular-nums">
                {session.clockInUtc
                  ? `Eingestempelt seit ${formatBerlinTime(session.clockInUtc)}`
                  : "Bereit für deine Schicht"}
              </span>
            </div>
          </div>

          {/* Gentle ArbZG break nudge */}
          {needsBreakSoon && (
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-peach-soft px-4 py-1.5 text-xs font-semibold text-peach-deep">
              <CoffeeIcon className="w-3.5 h-3.5" />
              <span>
                Pause empfohlen in {breakDueHours}h {String(breakDueMins).padStart(2, "0")}m
              </span>
            </div>
          )}
          {breakOverdue && (
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-peach-soft px-4 py-1.5 text-xs font-semibold text-peach-deep">
              <CoffeeIcon className="w-3.5 h-3.5" />
              <span>6 Stunden erreicht — bitte jetzt 30 Min Pause einlegen</span>
            </div>
          )}
          {session.status === "on_break" && (
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-sage-soft px-4 py-1.5 text-xs font-semibold text-sage">
              <CoffeeIcon className="w-3.5 h-3.5" />
              <span>Gute Erholung · Mindestpause 15 Min pro Block</span>
            </div>
          )}
          {session.status === "idle" && liveWorkSeconds > 0 && (
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-sage-soft px-4 py-1.5 text-xs font-semibold text-sage">
              <CheckCircleIcon className="w-3.5 h-3.5" />
              <span>Feierabend gespeichert · Bis zur nächsten Schicht!</span>
            </div>
          )}

          {/* Oversized 1-tap pill buttons */}
          <div className="mt-6 flex w-full max-w-sm flex-col sm:flex-row gap-3">
            {session.status === "idle" ? (
              <button
                id="btn-clock-in"
                type="button"
                onClick={onClockIn}
                className="spa-pill-primary w-full py-3.5 text-base"
              >
                Einstempeln
              </button>
            ) : (
              <>
                <button
                  id="btn-toggle-break"
                  type="button"
                  onClick={onToggleBreak}
                  className="spa-pill-peach flex-1 py-3.5"
                >
                  <CoffeeIcon className="w-4 h-4" />
                  {session.status === "on_break" ? "Pause beenden" : "Pause starten"}
                </button>
                <button
                  id="btn-clock-out"
                  type="button"
                  onClick={onClockOut}
                  className="spa-pill-primary flex-1 py-3.5"
                >
                  Ausstempeln
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Today's planned shift */}
      <section className="spa-card bg-sage-soft/45 p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <CalendarIcon className="w-4 h-4 text-sage" />
            Heute geplant
          </div>
          <span className="text-xs font-medium text-ink-secondary tabular-nums">
            Pause genommen: {Math.floor(liveBreakSeconds / 60)} / {session.plannedBreakMinutes} Min
          </span>
        </div>
        <p className="mt-2 text-base font-bold text-ink-primary">
          {session.plannedShiftTitle} · {session.plannedStartBerlin} – {session.plannedEndBerlin}
        </p>
        <p className="mt-0.5 text-xs text-ink-secondary">
          {session.plannedBreakMinutes} Min Pause eingeplant · Gesetzliche Ruhezeit (11h) erfüllt
        </p>

        {/* Soft horizontal shift progress bar */}
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/80">
          <div
            className="h-full rounded-full bg-sage transition-all duration-500"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        <p className="mt-3 text-xs text-ink-secondary">
          Nächste Schicht: <span className="font-semibold text-ink-primary">{session.nextShiftLabel}</span>
        </p>
      </section>

      {correctionSent && (
        <div className="rounded-chip bg-sage-soft px-4 py-3 text-xs font-semibold text-sage flex items-center gap-2">
          <CheckCircleIcon className="w-4 h-4 shrink-0" />
          Korrekturwunsch wurde mit Begründung zur Freigabe an die Praxisleitung gesendet.
        </div>
      )}

      {/* Gentle correction request modal */}
      {correctionOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/25 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Zeitkorrektur anfragen"
        >
          <form
            onSubmit={handleCorrectionSubmit}
            className="spa-card w-full max-w-md p-6 space-y-4 animate-gentle"
          >
            <div>
              <h2 className="text-lg font-bold text-ink-primary">Zeitkorrektur anfragen</h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Manuelle Änderungen werden DSGVO-konform protokolliert und von der Praxisleitung freigegeben.
              </p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="correction-time" className="block text-xs font-semibold text-ink-primary">
                Gewünschte Uhrzeit (Europe/Berlin)
              </label>
              <input
                id="correction-time"
                type="time"
                value={correctionTime}
                onChange={(e) => setCorrectionTime(e.target.value)}
                required
                className="w-full rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:border-sage focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="correction-reason" className="block text-xs font-semibold text-ink-primary">
                Kurze Begründung (Pflichtfeld)
              </label>
              <textarea
                id="correction-reason"
                rows={3}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="z. B. Patientenannahme an der Anmeldung, Stempeln erst später möglich"
                required
                className="w-full rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-sage focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCorrectionOpen(false)}
                className="rounded-full px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-surface-subtle"
              >
                Abbrechen
              </button>
              <button type="submit" className="spa-pill-primary py-2">
                Anfrage senden
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
