import React, { useMemo, useState } from "react";
import {
  CheckCircleIcon,
  CloseIcon,
  CoffeeIcon,
  DownloadIcon,
  PlusIcon,
  WarningIcon,
} from "../components/Icons";
import {
  evaluateWorkdayCompliance,
  exportWorkdayLogsToCsv,
  formatGermanShortDate,
  formatMinutesAsGermanHours,
  type BreakInterval,
  type WorkdayComplianceResult,
  type WorkdayLogEntry,
} from "../data/arbzgCheck";
import {
  formatBerlinTime,
  formatDurationHM,
  formatDurationHMS,
  type ClockSession,
} from "../data/types";

interface ClockInScreenProps {
  staffFullName: string;
  staffFirstName: string;
  locationName: string;
  session: ClockSession;
  liveWorkSeconds: number;
  liveBreakSeconds: number;
  workdayLogs: WorkdayLogEntry[];
  onClockIn: () => void;
  onToggleBreak: () => void;
  onClockOut: () => void;
  onSaveManualDay: (entry: WorkdayLogEntry) => void;
}

type EntryMode = "live" | "manual";

export function ClockInScreen({
  staffFullName,
  staffFirstName,
  locationName,
  session,
  liveWorkSeconds,
  liveBreakSeconds,
  workdayLogs,
  onClockIn,
  onToggleBreak,
  onClockOut,
  onSaveManualDay,
}: ClockInScreenProps): React.ReactElement {
  const [mode, setMode] = useState<EntryMode>("live");

  // Manual natural-language entry state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateIso, setDateIso] = useState<string>("2026-12-20");
  const [startTime, setStartTime] = useState<string>("08:00");
  const [endTime, setEndTime] = useState<string>("18:00");
  const [breaks, setBreaks] = useState<BreakInterval[]>([
    { id: "br-1", start: "12:00", end: "13:00" },
  ]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [exportedNotice, setExportedNotice] = useState<boolean>(false);

  // Friendly ArbZG explanation sheet state
  const [inspectedDay, setInspectedDay] = useState<{
    entry: WorkdayLogEntry;
    result: WorkdayComplianceResult;
  } | null>(null);

  const sortedDesc = useMemo(
    () => [...workdayLogs].sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
    [workdayLogs],
  );

  // Map each day to its compliance result (comparing against chronological previous day for 11h rest)
  const complianceById = useMemo(() => {
    const asc = [...workdayLogs].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    const map = new Map<string, WorkdayComplianceResult>();
    asc.forEach((entry, idx) => {
      const prev = idx > 0 ? asc[idx - 1] : null;
      map.set(entry.id, evaluateWorkdayCompliance(entry, prev));
    });
    return map;
  }, [workdayLogs]);

  // Live preview of manual entry compliance
  const manualPreview = useMemo(() => {
    const previousForDate = [...workdayLogs]
      .filter((l) => l.dateIso < dateIso)
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso))[0];
    return evaluateWorkdayCompliance(
      { dateIso, startTime, endTime, breaks },
      previousForDate ?? null,
    );
  }, [dateIso, startTime, endTime, breaks, workdayLogs]);

  const targetShiftSeconds = 8 * 3600;
  const progress = Math.min(1, liveWorkSeconds / targetShiftSeconds);
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const minutesUntilBreakDue = Math.max(0, 345 - Math.floor(liveWorkSeconds / 60));
  const breakDueHours = Math.floor(minutesUntilBreakDue / 60);
  const breakDueMins = minutesUntilBreakDue % 60;
  const needsBreakSoon =
    session.status === "working" && liveBreakSeconds < 15 * 60 && liveWorkSeconds < 6 * 3600;
  const breakOverdue =
    session.status === "working" && liveBreakSeconds < 30 * 60 && liveWorkSeconds >= 6 * 3600;

  function handleAddBreak(): void {
    setBreaks((prev) => [
      ...prev,
      { id: `br-${Date.now()}`, start: "15:00", end: "15:15" },
    ]);
  }

  function handleUpdateBreak(id: string, field: "start" | "end", value: string): void {
    setBreaks((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  }

  function handleRemoveBreak(id: string): void {
    setBreaks((prev) => prev.filter((b) => b.id !== id));
  }

  function handleSaveManual(e: React.FormEvent): void {
    e.preventDefault();
    const entry: WorkdayLogEntry = {
      id: editingId ?? `log-${dateIso}`,
      dateIso,
      dateLabel: formatGermanShortDate(dateIso),
      startTime,
      endTime,
      breaks,
      source: "manual",
    };
    onSaveManualDay(entry);
    setEditingId(null);
    setSavedNotice(
      manualPreview.status === "ok"
        ? "Tag gespeichert — alles nach Arbeitszeitgesetz in Ordnung."
        : "Tag gespeichert — tippe auf das Symbol, um den Hinweis zu prüfen.",
    );
    window.setTimeout(() => setSavedNotice(null), 4000);
  }

  function handleFixEntry(entry: WorkdayLogEntry): void {
    setInspectedDay(null);
    setEditingId(entry.id);
    setDateIso(entry.dateIso);
    setStartTime(entry.startTime);
    setEndTime(entry.endTime);
    setBreaks(
      entry.breaks.length > 0
        ? entry.breaks.map((b) => ({ ...b }))
        : [{ id: `br-${Date.now()}`, start: "12:00", end: "12:30" }],
    );
    setMode("manual");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleExport(): void {
    exportWorkdayLogsToCsv(staffFullName, workdayLogs);
    setExportedNotice(true);
    window.setTimeout(() => setExportedNotice(false), 3500);
  }

  return (
    <div className="mx-auto max-w-xl space-y-5 animate-gentle">
      {/* Warm personal greeting */}
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink-primary">
            Hallo, {staffFirstName}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {locationName} · Deine Arbeitszeit auf einen Blick
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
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
              : "Feierabend"}
        </span>
      </header>

      {/* Main Workday Recording Card: 2 Ultra-Simple Options */}
      <section className="spa-card overflow-hidden">
        {/* Effortless mode switcher: Live vs. Manual */}
        <div className="bg-sage-soft/55 p-3 border-b border-[rgba(31,45,40,0.06)]">
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-surface p-1 shadow-sm">
            <button
              id="tab-mode-live"
              type="button"
              onClick={() => setMode("live")}
              className={`min-h-[44px] rounded-full text-sm font-semibold transition ${
                mode === "live"
                  ? "bg-sage text-white shadow-sage"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Live stempeln
            </button>
            <button
              id="tab-mode-manual"
              type="button"
              onClick={() => setMode("manual")}
              className={`min-h-[44px] rounded-full text-sm font-semibold transition ${
                mode === "manual"
                  ? "bg-sage text-white shadow-sage"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Zeiten eintragen
            </button>
          </div>
        </div>

        {/* OPTION A: One-Tap Live Recording */}
        {mode === "live" && (
          <div className="flex flex-col items-center px-6 py-7">
            <div className="relative flex items-center justify-center">
              <svg width="204" height="204" viewBox="0 0 204 204" className="-rotate-90">
                <circle cx="102" cy="102" r={radius} fill="none" stroke="#E8F2EE" strokeWidth="12" />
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
                    : "Heute gearbeitet"}
                </span>
                <span className="mt-1 text-[11px] text-ink-muted tabular-nums">
                  {session.clockInUtc
                    ? `Gestartet um ${formatBerlinTime(session.clockInUtc)} Uhr`
                    : "Bereit für deinen Tag"}
                </span>
              </div>
            </div>

            {/* Gentle plain-language break nudge */}
            {needsBreakSoon && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-peach-soft px-4 py-2 text-xs font-semibold text-peach-deep">
                <CoffeeIcon className="w-4 h-4 shrink-0" />
                <span>
                  Denk an deine Pause in {breakDueHours} Std {String(breakDueMins).padStart(2, "0")} Min
                </span>
              </div>
            )}
            {breakOverdue && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#FCEAEA] px-4 py-2 text-xs font-semibold text-[#B54343]">
                <WarningIcon className="w-4 h-4 shrink-0" />
                <span>Über 6 Stunden ohne Pause — bitte jetzt 30 Min Pause machen</span>
              </div>
            )}
            {session.status === "on_break" && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-sage-soft px-4 py-2 text-xs font-semibold text-sage">
                <CoffeeIcon className="w-4 h-4 shrink-0" />
                <span>Schöne Pause · Pause bisher: {Math.floor(liveBreakSeconds / 60)} Min</span>
              </div>
            )}
            {session.status === "idle" && liveWorkSeconds > 0 && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-sage-soft px-4 py-2 text-xs font-semibold text-sage">
                <CheckCircleIcon className="w-4 h-4 shrink-0" />
                <span>Feierabend gespeichert &amp; unten in deiner Übersicht!</span>
              </div>
            )}

            {/* Big, obvious touch-friendly buttons */}
            <div className="mt-6 flex w-full max-w-sm flex-col sm:flex-row gap-3">
              {session.status === "idle" ? (
                <button
                  id="btn-clock-in"
                  type="button"
                  onClick={onClockIn}
                  className="spa-pill-primary w-full min-h-[54px] text-base"
                >
                  Arbeit starten
                </button>
              ) : (
                <>
                  <button
                    id="btn-toggle-break"
                    type="button"
                    onClick={onToggleBreak}
                    className="spa-pill-peach flex-1 min-h-[54px] text-base"
                  >
                    <CoffeeIcon className="w-5 h-5" />
                    {session.status === "on_break" ? "Pause beenden" : "Pause starten"}
                  </button>
                  <button
                    id="btn-clock-out"
                    type="button"
                    onClick={onClockOut}
                    className="spa-pill-primary flex-1 min-h-[54px] text-base"
                  >
                    Feierabend
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* OPTION B: Simple Natural-Language Manual Time Entry */}
        {mode === "manual" && (
          <form onSubmit={handleSaveManual} className="p-5 sm:p-6 space-y-5">
            {editingId && (
              <div className="flex items-center justify-between rounded-chip bg-sage-soft/75 px-3.5 py-2 text-xs font-semibold text-sage">
                <span>Eintrag vom {formatGermanShortDate(dateIso)} anpassen</span>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="underline hover:opacity-80"
                >
                  Neu anlegen
                </button>
              </div>
            )}

            {/* Day selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="manual-date" className="text-sm font-semibold text-ink-primary">
                Tag auswählen
              </label>
              <input
                id="manual-date"
                type="date"
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                required
                className="min-h-[44px] rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-canvas px-3.5 py-2 text-sm font-semibold text-ink-primary focus:border-sage focus:outline-none"
              />
            </div>

            {/* Natural-language workday row */}
            <div className="rounded-[16px] bg-canvas p-4 space-y-3 border border-[rgba(31,45,40,0.06)]">
              <p className="text-sm font-semibold text-ink-primary">Gearbeitet</p>
              <div className="flex flex-wrap items-center gap-2.5 text-sm text-ink-secondary">
                <span>von</span>
                <input
                  id="manual-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="min-h-[46px] flex-1 min-w-[115px] rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-surface px-3.5 text-base font-bold text-ink-primary tabular-nums focus:border-sage focus:outline-none"
                />
                <span>bis</span>
                <input
                  id="manual-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  className="min-h-[46px] flex-1 min-w-[115px] rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-surface px-3.5 text-base font-bold text-ink-primary tabular-nums focus:border-sage focus:outline-none"
                />
                <span>Uhr</span>
              </div>
            </div>

            {/* Natural-language breaks section */}
            <div className="rounded-[16px] bg-canvas p-4 space-y-3 border border-[rgba(31,45,40,0.06)]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-ink-primary">Pausen</p>
                <button
                  id="btn-add-break"
                  type="button"
                  onClick={handleAddBreak}
                  className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-3 py-1.5 text-xs font-semibold text-sage hover:bg-[#dcebe4]"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  Pause hinzufügen
                </button>
              </div>

              {breaks.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Noch keine Pause eingetragen. Tippe oben auf „Pause hinzufügen“.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {breaks.map((br) => (
                    <div key={br.id} className="flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
                      <span>von</span>
                      <input
                        type="time"
                        aria-label="Pause Beginn"
                        value={br.start}
                        onChange={(e) => handleUpdateBreak(br.id, "start", e.target.value)}
                        className="min-h-[44px] flex-1 min-w-[105px] rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-surface px-3 text-sm font-bold text-ink-primary tabular-nums focus:border-sage focus:outline-none"
                      />
                      <span>bis</span>
                      <input
                        type="time"
                        aria-label="Pause Ende"
                        value={br.end}
                        onChange={(e) => handleUpdateBreak(br.id, "end", e.target.value)}
                        className="min-h-[44px] flex-1 min-w-[105px] rounded-[14px] border border-[rgba(31,45,40,0.14)] bg-surface px-3 text-sm font-bold text-ink-primary tabular-nums focus:border-sage focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveBreak(br.id)}
                        aria-label="Pause entfernen"
                        className="flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-peach-deep"
                      >
                        <CloseIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Instant Net Hours + Break Total + Live ArbZG Symbol */}
            <div className="rounded-[16px] border border-[rgba(31,45,40,0.08)] bg-surface-subtle/70 p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs text-ink-secondary">Netto-Arbeitszeit</span>
                  <span className="text-lg font-bold text-ink-primary tabular-nums">
                    {formatMinutesAsGermanHours(manualPreview.netMinutes)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-ink-secondary">Pausen gesamt</span>
                  <span className="text-lg font-bold text-ink-primary tabular-nums">
                    {manualPreview.breakMinutes} Min
                  </span>
                </div>
              </div>

              {/* Instant visual compliance badge */}
              <div
                className={`flex items-start gap-2.5 rounded-chip px-3.5 py-2.5 text-xs font-semibold ${
                  manualPreview.status === "ok"
                    ? "bg-sage-soft text-sage"
                    : manualPreview.status === "warning"
                      ? "bg-[#FEF6E4] text-[#9A6700]"
                      : "bg-[#FCEAEA] text-[#B54343]"
                }`}
              >
                {manualPreview.status === "ok" ? (
                  <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <WarningIcon className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  {manualPreview.status === "ok" ? (
                    <span>Alles in Ordnung — alle Pausen- und Zeitregeln sind erfüllt.</span>
                  ) : (
                    <div className="space-y-1">
                      {manualPreview.issues.map((issue) => (
                        <p key={issue.code}>
                          <strong className="font-bold">{issue.title}:</strong> {issue.explanation}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <button
              id="btn-save-manual-day"
              type="submit"
              className="spa-pill-primary w-full min-h-[54px] text-base"
            >
              {editingId ? "Änderung speichern" : "Tag speichern"}
            </button>
          </form>
        )}
      </section>

      {savedNotice && (
        <div className="rounded-chip bg-sage-soft px-4 py-3 text-xs font-semibold text-sage flex items-center gap-2">
          <CheckCircleIcon className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Daily Overview with Instant ArbZG Icons & Easy Export Button */}
      <section className="spa-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink-primary">Meine letzten Tage</h2>
            <p className="text-xs text-ink-secondary">
              Tippe auf ein Symbol, um Hinweise zu sehen oder Zeiten anzupassen
            </p>
          </div>
          <button
            id="btn-quick-export"
            type="button"
            onClick={handleExport}
            className="spa-pill-soft min-h-[42px] px-4 text-xs sm:text-sm"
          >
            <DownloadIcon className="w-4 h-4" />
            {exportedNotice ? "Exportiert ✓" : "Exportieren"}
          </button>
        </div>

        <ul className="space-y-2.5">
          {sortedDesc.map((entry) => {
            const check = complianceById.get(entry.id) ?? evaluateWorkdayCompliance(entry, null);
            const isOk = check.status === "ok";
            const isWarn = check.status === "warning";

            return (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-[16px] border border-[rgba(31,45,40,0.07)] bg-canvas/65 px-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-ink-primary">{entry.dateLabel}</span>
                    <span className="text-xs font-medium text-ink-secondary tabular-nums">
                      {entry.startTime} – {entry.endTime} Uhr
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                    Netto <strong className="text-ink-primary">{formatMinutesAsGermanHours(check.netMinutes)}</strong> · Pause {check.breakMinutes} Min
                  </p>
                </div>

                {/* Unmistakable Tappable Compliance Symbol */}
                <button
                  type="button"
                  onClick={() => setInspectedDay({ entry, result: check })}
                  aria-label={
                    isOk
                      ? `${entry.dateLabel}: Alles in Ordnung`
                      : `${entry.dateLabel}: Hinweis anzeigen`
                  }
                  className={`flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                    isOk
                      ? "bg-sage-soft text-sage hover:bg-[#dcebe4]"
                      : isWarn
                        ? "bg-[#FEF6E4] text-[#9A6700] hover:bg-[#FCECC9]"
                        : "bg-[#FCEAEA] text-[#B54343] hover:bg-[#F9D6D6]"
                  }`}
                >
                  {isOk ? (
                    <>
                      <CheckCircleIcon className="w-5 h-5" />
                      <span className="hidden sm:inline">OK</span>
                    </>
                  ) : (
                    <>
                      <WarningIcon className="w-5 h-5" />
                      <span className="hidden sm:inline">{isWarn ? "Hinweis" : "Prüfen"}</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Friendly Plain-Language German Explanation Sheet */}
      {inspectedDay && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink-primary/30 p-3 sm:p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Details zum Arbeitstag"
          onClick={() => setInspectedDay(null)}
        >
          <div
            className="spa-card w-full max-w-md p-6 space-y-4 animate-gentle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-ink-primary">
                  {inspectedDay.entry.dateLabel} · {inspectedDay.entry.startTime}–{inspectedDay.entry.endTime} Uhr
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                  Netto: {formatMinutesAsGermanHours(inspectedDay.result.netMinutes)} · Pause: {inspectedDay.result.breakMinutes} Min
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedDay(null)}
                aria-label="Schließen"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-canvas text-ink-secondary hover:text-ink-primary"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            {inspectedDay.result.status === "ok" ? (
              <div className="rounded-[16px] bg-sage-soft/80 p-4 flex items-start gap-3 text-sage">
                <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-bold">Alles in Ordnung!</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Arbeitszeit, Pausen und Ruhezeit entsprechen vollständig dem Arbeitszeitgesetz.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {inspectedDay.result.issues.map((issue) => (
                  <div
                    key={issue.code}
                    className={`rounded-[16px] p-4 flex items-start gap-3 ${
                      issue.severity === "violation"
                        ? "bg-[#FCEAEA] text-[#B54343]"
                        : "bg-[#FEF6E4] text-[#9A6700]"
                    }`}
                  >
                    <WarningIcon className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold">{issue.title}</p>
                      <p className="text-xs leading-relaxed text-ink-primary">
                        {issue.explanation}
                      </p>
                      <p className="text-xs font-medium text-ink-secondary">{issue.fixHint}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                id="btn-fix-entry-now"
                type="button"
                onClick={() => handleFixEntry(inspectedDay.entry)}
                className="spa-pill-primary flex-1 min-h-[48px]"
              >
                Eintrag direkt anpassen
              </button>
              <button
                type="button"
                onClick={() => setInspectedDay(null)}
                className="min-h-[48px] rounded-full bg-surface-subtle px-5 text-sm font-semibold text-ink-secondary hover:text-ink-primary"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
