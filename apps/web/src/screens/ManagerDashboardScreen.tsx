import React, { useState } from "react";
import { CheckCircleIcon, CoffeeIcon, StaffAvatar } from "../components/Icons";
import type { LeaveRequest, PracticeSummary, StaffMember } from "../data/types";

interface ManagerDashboardScreenProps {
  practice: PracticeSummary;
  staff: StaffMember[];
  leaveRequests: LeaveRequest[];
  onApproveLeave: (id: string) => void;
  onDeclineLeave: (id: string) => void;
  onNavigateShifts: () => void;
}

export function ManagerDashboardScreen({
  practice,
  staff,
  leaveRequests,
  onApproveLeave,
  onDeclineLeave,
  onNavigateShifts,
}: ManagerDashboardScreenProps): React.ReactElement {
  const [remindedIds, setRemindedIds] = useState<string[]>([]);

  const activeStaff = staff.filter((s) => s.liveStatus === "working" || s.liveStatus === "on_break");
  const onBreakCount = staff.filter((s) => s.liveStatus === "on_break").length;
  const pendingLeaves = leaveRequests.filter((r) => r.status === "pending");
  const breakSoonStaff = staff.filter(
    (s) => s.liveStatus === "working" && s.workedMinutesToday >= 300 && s.breakMinutesToday < 15,
  );

  function handleSendReminder(staffId: string): void {
    setRemindedIds((prev) => (prev.includes(staffId) ? prev : [...prev, staffId]));
  }

  return (
    <div className="space-y-6 animate-gentle">
      {/* Top greeting header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink-primary">
            Willkommen zurück, Sabine
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Donnerstag, 19. Dezember 2026 · {practice.locationName}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-full border border-[rgba(31,45,40,0.08)] bg-surface px-4 py-2 text-xs font-semibold text-ink-primary shadow-sm">
          <span className="h-2 w-2 rounded-full bg-sage" />
          <span>
            {practice.locationName} · {activeStaff.length}/{staff.length} anwesend
          </span>
        </div>
      </header>

      {/* 3 Calm KPI cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="spa-card p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-secondary">Heute im Dienst</span>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold tracking-tight text-ink-primary tabular-nums">
              {activeStaff.length} MFA
            </span>
            <div className="flex -space-x-2">
              {activeStaff.slice(0, 4).map((member) => (
                <div key={member.id} className="ring-2 ring-surface rounded-full">
                  <StaffAvatar initials={member.initials} tone={member.avatarTone} size="sm" />
                </div>
              ))}
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-secondary">
            Anwesend · {onBreakCount} in Pause
          </p>
        </div>

        <div className="spa-card p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-peach-deep">Offene Anfragen</span>
          <div className="mt-3">
            <span className="text-3xl font-bold tracking-tight text-peach-deep tabular-nums">
              {pendingLeaves.length}
            </span>
          </div>
          <p className="mt-3 text-xs text-ink-secondary">
            {pendingLeaves.length === 0
              ? "Alle Urlaubsanträge bearbeitet"
              : `${pendingLeaves.length} Urlaubsantrag wartet auf Freigabe`}
          </p>
        </div>

        <div className="spa-card p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-secondary">ArbZG-Check</span>
          <div className="mt-3 flex items-center gap-2 text-sage">
            <span className="text-xl font-bold leading-snug tracking-tight">
              Alles im grünen Bereich
            </span>
            <CheckCircleIcon className="w-5 h-5 shrink-0" />
          </div>
          <p className="mt-3 text-xs text-ink-secondary">
            Alle Pausen, 10h-Grenzen & 11h-Ruhezeiten eingehalten
          </p>
        </div>
      </section>

      {/* Two-column main content */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Live team presence */}
        <div className="spa-card lg:col-span-7 p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-bold text-ink-primary">Team heute live</h2>
              <p className="text-xs text-ink-secondary">Status & aktuelle Schichten</p>
            </div>
            <button
              type="button"
              onClick={onNavigateShifts}
              className="text-xs font-semibold text-sage hover:underline"
            >
              Zum Dienstplan →
            </button>
          </div>

          <ul className="divide-y divide-[rgba(31,45,40,0.06)]">
            {staff.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-3 min-w-0">
                  <StaffAvatar initials={member.initials} tone={member.avatarTone} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink-primary">{member.name}</p>
                    <p className="truncate text-xs text-ink-secondary">
                      {member.roleLabel} · {member.todayShiftLabel}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                    member.liveStatus === "working"
                      ? "bg-sage-soft text-sage"
                      : member.liveStatus === "on_break"
                        ? "bg-peach-soft text-peach-deep"
                        : "bg-surface-subtle text-ink-secondary"
                  }`}
                >
                  {member.liveStatus === "working"
                    ? "Im Dienst"
                    : member.liveStatus === "on_break"
                      ? "In Pause"
                      : member.todayShiftLabel}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Gentle nudges & 1-click approvals */}
        <div className="spa-card lg:col-span-5 p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-ink-primary">Sanfte Hinweise</h2>
            <p className="text-xs text-ink-secondary">Empfehlungen & Freigaben für heute</p>
          </div>

          <div className="space-y-3.5">
            {breakSoonStaff.map((member) => {
              const reminded = remindedIds.includes(member.id);
              const hrs = Math.floor(member.workedMinutesToday / 60);
              const mins = member.workedMinutesToday % 60;
              return (
                <div
                  key={member.id}
                  className="rounded-[16px] border border-[#F3D1C5] bg-peach-soft/75 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-peach" />
                      <div>
                        <p className="text-sm font-semibold text-ink-primary">
                          {member.name}: Pause bald fällig
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Arbeitszeit {hrs}h {mins}m erreicht · Empfohlene Pause: 30 Min
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      disabled={reminded}
                      onClick={() => handleSendReminder(member.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        reminded
                          ? "bg-white/70 text-sage"
                          : "bg-white text-peach-deep shadow-sm hover:bg-peach-soft"
                      }`}
                    >
                      <CoffeeIcon className="w-3.5 h-3.5" />
                      {reminded ? "Erinnerung gesendet ✓" : "Freundlich erinnern"}
                    </button>
                  </div>
                </div>
              );
            })}

            {pendingLeaves.map((req) => (
              <div
                key={req.id}
                className="rounded-[16px] border border-sage-border bg-sage-soft/65 p-4"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-sage" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink-primary">
                      Urlaubsantrag von {req.staffName.split(" ")[0]}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {req.startDateIso} bis {req.endDateIso} · {req.workDays} Arbeitstage ({req.label})
                    </p>
                    {req.hasOverlapWarning && (
                      <p className="mt-1 text-[11px] font-medium text-peach-deep">
                        Hinweis: Überschneidung mit Ferienwoche — Besetzung bleibt gesichert.
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onDeclineLeave(req.id)}
                    className="rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-white"
                  >
                    Ablehnen
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveLeave(req.id)}
                    className="rounded-full bg-sage px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sage-hover"
                  >
                    Genehmigen
                  </button>
                </div>
              </div>
            ))}

            {breakSoonStaff.length === 0 && pendingLeaves.length === 0 && (
              <div className="rounded-[16px] bg-surface-subtle p-5 text-center">
                <p className="text-sm font-semibold text-sage">Alles erledigt für heute</p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Keine offenen Freigaben oder Pausenhinweise.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
