import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  clockInShift,
  clockOutShift,
  correctTimeEntry,
  endShiftBreak,
  fetchActiveShift,
  fetchTimesheet,
  startShiftBreak,
  type ActiveShiftDto,
  type ComplianceAlertDto,
  type DemoUserDto,
  type TimesheetDayDto,
  type TimesheetResponseDto,
} from "@/lib/api";
import {
  cn,
  formatBerlinDateLabel,
  formatBerlinTime,
  formatMinutesAsHm,
  formatSignedMinutes,
} from "@/lib/utils";

interface TimeTrackingPageProps {
  currentUser: DemoUserDto | null;
}

interface CorrectionFormState {
  entryId: string;
  dateKey: string;
  clockInHm: string;
  clockOutHm: string;
  breakMinutes: string;
  reason: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
}

/** Converts `YYYY-MM-DD` + `HH:MM` in Europe/Berlin to an ISO UTC string. */
function berlinHmToUtcIso(dateKey: string, hm: string): string {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const [hh, mm] = hm.split(":").map(Number) as [number, number];
  // Probe UTC guess and adjust by actual Europe/Berlin offset (handles CET/CEST accurately).
  const guess = Date.UTC(y, m - 1, d, hh, mm, 0);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const seen = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  const offsetMs = seen - guess;
  return new Date(guess - offsetMs).toISOString();
}

function statusPill(day: TimesheetDayDto): { label: string; className: string } {
  const firstAlert = day.alerts[0];
  if (day.status === "IN_PROGRESS") {
    return { label: "In Progress", className: "bg-amber-100 text-amber-800" };
  }
  if (firstAlert) {
    return {
      label:
        firstAlert.code === "BREAK_TOO_SHORT"
          ? `Break <${firstAlert.limitMinutes}m`
          : firstAlert.code === "DAILY_HARD_LIMIT" || firstAlert.code === "MINOR_DAILY_LIMIT"
            ? `Daily >${Math.round(firstAlert.limitMinutes / 60)}h`
            : firstAlert.code,
      className:
        firstAlert.severity === "RED" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800",
    };
  }
  if (day.holidayName && day.entries.length === 0) {
    return {
      label: day.holidayFraction === 0.5 ? "0.5 Feiertag" : "Feiertag",
      className: "bg-blue-100 text-blue-700",
    };
  }
  if (day.entries.length > 0) {
    return { label: "OK", className: "bg-emerald-100 text-emerald-700" };
  }
  return { label: "—", className: "bg-slate-100 text-slate-500" };
}

export function TimeTrackingPage({ currentUser }: TimeTrackingPageProps) {
  const [month, setMonth] = useState("2026-12");
  const [activeShift, setActiveShift] = useState<ActiveShiftDto | null>(null);
  const [timesheet, setTimesheet] = useState<TimesheetResponseDto | null>(null);
  const [lastAlerts, setLastAlerts] = useState<ComplianceAlertDto[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showAllDays, setShowAllDays] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [correction, setCorrection] = useState<CorrectionFormState | null>(null);

  const reloadAll = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [active, ts] = await Promise.all([
        fetchActiveShift(currentUser.id),
        fetchTimesheet(month, currentUser.id),
      ]);
      setActiveShift(active);
      setTimesheet(ts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load time tracking data");
    }
  }, [currentUser, month]);

  useEffect(() => {
    if (!currentUser) return;
    let mounted = true;
    Promise.all([fetchActiveShift(currentUser.id), fetchTimesheet(month, currentUser.id)])
      .then(([active, ts]) => {
        if (!mounted) return;
        setActiveShift(active);
        setTimesheet(ts);
      })
      .catch((err: unknown) => {
        if (mounted) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to load time tracking data");
        }
      });
    return () => {
      mounted = false;
    };
  }, [currentUser, month]);

  useEffect(() => {
    if (!activeShift?.activeEntry) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeShift?.activeEntry]);

  const liveTimers = useMemo(() => {
    const entry = activeShift?.activeEntry;
    if (!entry) {
      return { netSeconds: 0, breakMinutes: 0, inBreak: false };
    }
    const startMs = new Date(entry.clock_in_utc).getTime();
    let closedBreakMs = 0;
    let openBreakStartMs: number | null = null;
    for (const b of entry.break_entries) {
      if (b.end_utc) {
        closedBreakMs += Math.max(
          0,
          new Date(b.end_utc).getTime() - new Date(b.start_utc).getTime(),
        );
      } else {
        openBreakStartMs = new Date(b.start_utc).getTime();
      }
    }
    const effectiveEndMs = openBreakStartMs ?? nowMs;
    const netMs = Math.max(0, effectiveEndMs - startMs - closedBreakMs);
    const currentOpenBreakMs = openBreakStartMs ? Math.max(0, nowMs - openBreakStartMs) : 0;
    return {
      netSeconds: Math.floor(netMs / 1000),
      breakMinutes: Math.round((closedBreakMs + currentOpenBreakMs) / 60_000),
      inBreak: openBreakStartMs !== null,
    };
  }, [activeShift?.activeEntry, nowMs]);

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await fn();
      await reloadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  function openCorrectionForDay(day: TimesheetDayDto) {
    const first = day.entries[0];
    if (!first) return;
    setCorrection({
      entryId: first.id,
      dateKey: day.date,
      clockInHm: formatBerlinTime(first.clockInUtc),
      clockOutHm: first.clockOutUtc ? formatBerlinTime(first.clockOutUtc) : "16:00",
      breakMinutes: String(first.breakMinutes),
      reason: "",
    });
  }

  function openDefaultCorrection() {
    const dayWithEntry = timesheet?.days.find((d) => d.entries.length > 0);
    if (dayWithEntry) {
      openCorrectionForDay(dayWithEntry);
    } else {
      setErrorMsg("No logged shift in this month to correct yet.");
    }
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!correction) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const clockInUtc = berlinHmToUtcIso(correction.dateKey, correction.clockInHm);
      const clockOutUtc = berlinHmToUtcIso(correction.dateKey, correction.clockOutHm);
      const res = await correctTimeEntry(correction.entryId, {
        clockInUtc,
        clockOutUtc,
        breakMinutes: Number(correction.breakMinutes || 0),
        reason: correction.reason,
      });
      setCorrection(null);
      setStatusMsg(
        `Correction saved and recorded in immutable audit_logs (${res.auditLog.id.slice(0, 8)}…).`,
      );
      await reloadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to apply time correction");
    } finally {
      setBusy(false);
    }
  }

  const displayedDays = useMemo(() => {
    if (!timesheet) return [];
    if (showAllDays) return timesheet.days;
    return timesheet.days.filter(
      (d) => d.entries.length > 0 || d.holidayName !== null || d.status === "IN_PROGRESS",
    );
  }, [timesheet, showAllDays]);

  const activeAlerts = [...(activeShift?.alerts ?? []), ...lastAlerts];
  const activeEntry = activeShift?.activeEntry ?? null;
  const targetMinutes = activeShift?.targetMinutes ?? 462;
  const requiredBreak = activeShift?.metrics?.requiredBreakMinutes ?? 30;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Time Tracking &amp; Timesheet</h1>
          <p className="text-sm text-slate-500">
            {currentUser
              ? `${currentUser.first_name} ${currentUser.last_name} · ${currentUser.employee_type.name} (${Number(currentUser.employee_type.weekly_hours)}h/wk) · Monthly Saldo: ${formatSignedMinutes(timesheet?.summary.totalSaldoMinutes ?? 0)}`
              : "Loading employee profile…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          />
          <Button variant="outline" size="sm" onClick={openDefaultCorrection}>
            + Request Time Correction
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700">
          {statusMsg}
        </div>
      )}

      {/* Top Layout: Clock Control + Mobile PWA Preview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* One-Click Clock Control Widget */}
          <section className="rounded-xl bg-slate-900 p-6 text-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {activeEntry
                    ? liveTimers.inBreak
                      ? `On Break · Clocked in at ${formatBerlinTime(activeEntry.clock_in_utc)}`
                      : `Active Shift · Clocked in at ${formatBerlinTime(activeEntry.clock_in_utc)}`
                    : "Ready to Clock In"}
                </div>
                <div className="mt-1 font-mono text-4xl font-bold tracking-tight sm:text-5xl">
                  {formatHms(liveTimers.netSeconds)}
                </div>
                <div className="mt-2 text-xs text-slate-300">
                  Break today: <strong>{liveTimers.breakMinutes}m logged</strong> · Target today:{" "}
                  <strong>{formatMinutesAsHm(targetMinutes)}</strong>
                  {currentUser?.employee_type.is_minor && (
                    <span className="ml-2 rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                      JArbSchG &lt;18y Active
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {!activeEntry ? (
                  <>
                    <Button
                      size="lg"
                      disabled={busy}
                      className="bg-emerald-600 text-white hover:bg-emerald-500"
                      onClick={() =>
                        void runAction(async () => {
                          const res = await clockInShift();
                          setLastAlerts(res.alerts);
                          setStatusMsg("Clocked in cleanly.");
                        })
                      }
                    >
                      Clock In (Einstempeln)
                    </Button>
                    <Button
                      size="lg"
                      variant="secondary"
                      disabled={busy}
                      title="Starts a shift backdated 5h 48m ago so you can test the ArbZG §4 break reminder immediately"
                      onClick={() =>
                        void runAction(async () => {
                          const backdated = new Date(Date.now() - 348 * 60_000).toISOString();
                          const res = await clockInShift(backdated);
                          setLastAlerts(res.alerts);
                          setStatusMsg("Started 5h 48m demo shift to demonstrate ArbZG §4 alert.");
                        })
                      }
                    >
                      Demo: 5h48m Shift
                    </Button>
                  </>
                ) : (
                  <>
                    {!liveTimers.inBreak ? (
                      <Button
                        size="lg"
                        disabled={busy}
                        className="bg-amber-500 text-slate-950 hover:bg-amber-400"
                        onClick={() =>
                          void runAction(async () => {
                            await startShiftBreak(activeEntry.id);
                            setStatusMsg("Break started.");
                          })
                        }
                      >
                        Pause / Start Break
                      </Button>
                    ) : (
                      <Button
                        size="lg"
                        disabled={busy}
                        className="bg-blue-500 text-white hover:bg-blue-400"
                        onClick={() =>
                          void runAction(async () => {
                            await endShiftBreak(activeEntry.id);
                            setStatusMsg("Break ended.");
                          })
                        }
                      >
                        Resume Work / End Break
                      </Button>
                    )}
                    <Button
                      size="lg"
                      variant="destructive"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          const res = await clockOutShift(activeEntry.id);
                          setLastAlerts(res.alerts);
                          setStatusMsg(
                            `Clocked out (${formatMinutesAsHm(res.workMinutes)} net worked).`,
                          );
                        })
                      }
                    >
                      Clock Out (Feierabend)
                    </Button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Proactive ArbZG §4 Break Reminder Banner */}
          {activeAlerts.length > 0 && (
            <div className="space-y-2">
              {activeAlerts.map((alert, i) => (
                <div
                  key={`${alert.code}-${i}`}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs",
                    alert.severity === "RED"
                      ? "border-red-300 bg-red-50 text-red-900"
                      : "border-amber-300 bg-amber-50 text-amber-900",
                  )}
                >
                  <div>
                    <span className="mr-2 font-bold">
                      {alert.severity === "RED" ? "ArbZG Violation" : "ArbZG §4 Break Reminder"} (
                      {alert.code}):
                    </span>
                    {alert.message}
                  </div>
                  <span className="rounded bg-white/80 px-2 py-0.5 font-semibold">
                    {alert.actualMinutes}m / {alert.limitMinutes}m
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Monthly Timesheet Table */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-800">{month} Timesheet</h2>
                <div className="text-[11px] text-slate-500">
                  Net: {formatMinutesAsHm(timesheet?.summary.totalNetMinutes ?? 0)} · Target:{" "}
                  {formatMinutesAsHm(timesheet?.summary.totalTargetMinutes ?? 0)} · Saldo:{" "}
                  {formatSignedMinutes(timesheet?.summary.totalSaldoMinutes ?? 0)}
                </div>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={showAllDays}
                  onChange={(e) => setShowAllDays(e.target.checked)}
                />
                Show empty days
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-3 py-3">In / Out (Berlin)</th>
                    <th className="px-3 py-3">Break</th>
                    <th className="px-3 py-3">Net</th>
                    <th className="px-3 py-3">Target</th>
                    <th className="px-3 py-3">Saldo</th>
                    <th className="px-3 py-3">Flag</th>
                    <th className="px-4 py-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedDays.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                        No entries or holidays logged in {month}. Click Clock In above or switch to
                        Sarah Müller to view seeded entries.
                      </td>
                    </tr>
                  ) : (
                    displayedDays.map((day) => {
                      const pill = statusPill(day);
                      const first = day.entries[0];
                      return (
                        <tr key={day.date} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {formatBerlinDateLabel(day.date)}
                            <div className="text-[10px] text-slate-400">{day.date}</div>
                          </td>
                          <td className="px-3 py-3 text-slate-700">
                            {day.entries.length > 0 ? (
                              day.entries.map((e) => (
                                <div key={e.id}>
                                  {formatBerlinTime(e.clockInUtc)} –{" "}
                                  {e.clockOutUtc ? formatBerlinTime(e.clockOutUtc) : "Active"}
                                </div>
                              ))
                            ) : day.holidayName ? (
                              <span className="text-blue-700">{day.holidayName}</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">{day.breakMinutes}m</td>
                          <td className="px-3 py-3 font-medium text-slate-900">
                            {formatMinutesAsHm(day.netMinutes)}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {formatMinutesAsHm(day.targetMinutes)}
                          </td>
                          <td
                            className={cn(
                              "px-3 py-3 font-semibold",
                              day.saldoMinutes < 0 ? "text-red-600" : "text-emerald-700",
                            )}
                          >
                            {formatSignedMinutes(day.saldoMinutes)}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                pill.className,
                              )}
                            >
                              {pill.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {first && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openCorrectionForDay(day)}
                              >
                                Correct
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Mobile Web / PWA Preview Card */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-400">
            Mobile Web / PWA View
          </div>
          <div className="mx-auto max-w-[290px] rounded-[28px] border-4 border-slate-800 bg-slate-50 p-4 shadow-inner">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">ArbeitsZeit</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  activeEntry ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700",
                )}
              >
                {activeEntry ? (liveTimers.inBreak ? "On Break" : "Clocked In") : "Off Duty"}
              </span>
            </div>

            <div className="mt-3 rounded-xl bg-slate-900 p-4 text-center text-white">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Today Net Worked
              </div>
              <div className="mt-1 font-mono text-2xl font-bold">
                {pad2(Math.floor(liveTimers.netSeconds / 3600))}:
                {pad2(Math.floor((liveTimers.netSeconds % 3600) / 60))}
              </div>
              <div className="mt-1 text-[11px] text-slate-300">
                Break: {liveTimers.breakMinutes}m / {requiredBreak}m req
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {!activeEntry ? (
                <Button
                  size="sm"
                  disabled={busy}
                  className="col-span-2 bg-emerald-600 text-white hover:bg-emerald-500"
                  onClick={() => void runAction(async () => void (await clockInShift()))}
                >
                  Clock In
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    disabled={busy}
                    className="bg-amber-500 text-slate-950 hover:bg-amber-400"
                    onClick={() =>
                      void runAction(async () =>
                        liveTimers.inBreak
                          ? void (await endShiftBreak(activeEntry.id))
                          : void (await startShiftBreak(activeEntry.id)),
                      )
                    }
                  >
                    {liveTimers.inBreak ? "End Break" : "Start Break"}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => void (await clockOutShift(activeEntry.id)))
                    }
                  >
                    Clock Out
                  </Button>
                </>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-xs">
              <div className="mb-2 font-semibold text-slate-800">My Balances</div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">Monthly Saldo</span>
                  <span className="font-semibold text-slate-900">
                    {formatSignedMinutes(timesheet?.summary.totalSaldoMinutes ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Annual Vacation</span>
                  <span className="font-semibold text-slate-900">
                    {timesheet?.summary.vacationDaysPerYear ??
                      currentUser?.vacation_days_per_year ??
                      30}{" "}
                    days
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Region</span>
                  <span className="font-semibold text-slate-900">
                    {timesheet?.practice.bundesland ?? currentUser?.practice.bundesland ?? "BY"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Time Correction Modal */}
      {correction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={submitCorrection}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Time Correction ({correction.dateKey})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Manual time edits require a justification reason and manager approval; every change is
              appended to the immutable audit log.
            </p>

            {currentUser?.role === "EMPLOYEE" && (
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                Active role is EMPLOYEE. Submitting will return HTTP 403 unless switched to a
                MANAGER or ADMIN.
              </div>
            )}

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Clock In</label>
                  <input
                    type="time"
                    required
                    value={correction.clockInHm}
                    onChange={(e) =>
                      setCorrection((c) => (c ? { ...c, clockInHm: e.target.value } : c))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Clock Out</label>
                  <input
                    type="time"
                    required
                    value={correction.clockOutHm}
                    onChange={(e) =>
                      setCorrection((c) => (c ? { ...c, clockOutHm: e.target.value } : c))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Break (min)</label>
                  <input
                    type="number"
                    min="0"
                    max="240"
                    required
                    value={correction.breakMinutes}
                    onChange={(e) =>
                      setCorrection((c) => (c ? { ...c, breakMinutes: e.target.value } : c))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  Mandatory Reason (Begründung)
                </label>
                <textarea
                  rows={3}
                  value={correction.reason}
                  onChange={(e) => setCorrection((c) => (c ? { ...c, reason: e.target.value } : c))}
                  placeholder="e.g. Employee forgot to end lunch break at 11:30"
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCorrection(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Applying…" : "Approve & Save Audit Entry"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
