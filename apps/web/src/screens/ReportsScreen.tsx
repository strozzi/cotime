import React, { useState } from "react";
import { CheckCircleIcon, DownloadIcon, StaffAvatar } from "../components/Icons";
import { formatBerlinTime, type AuditEntry, type StaffMember } from "../data/types";

interface ReportsScreenProps {
  staff: StaffMember[];
  auditEntries: AuditEntry[];
}

const MINIJOB_CAP_EUR = 556;

export function ReportsScreen({ staff, auditEntries }: ReportsScreenProps): React.ReactElement {
  const [exported, setExported] = useState(false);

  function handleExportCsv(): void {
    const header = ["Name", "Mitarbeitertyp", "Wochensoll_Std", "Monat_Ist_Std", "Minijob_EUR"].join(
      ";",
    );
    const rows = staff.map((s) =>
      [
        s.name,
        s.roleLabel,
        s.weeklyTargetHours.toFixed(1).replace(".", ","),
        s.monthlyHoursWorked.toFixed(1).replace(".", ","),
        s.minijobEarnedEur !== undefined ? String(s.minijobEarnedEur) : "",
      ].join(";"),
    );
    const csv = "\uFEFF" + [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ArbeitsZeit_Steuerberater_2026-12.csv";
    link.click();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 3500);
  }

  return (
    <div className="space-y-6 animate-gentle">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-ink-primary">
            Berichte & Steuerberater-Export
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Monatsübersicht Dezember 2026 · Minijob-Grenze (556 €) & unveränderliches Audit-Protokoll
          </p>
        </div>
        <button
          id="btn-export-csv"
          type="button"
          onClick={handleExportCsv}
          className="spa-pill-primary self-start sm:self-auto"
        >
          <DownloadIcon className="w-4 h-4" />
          {exported ? "CSV heruntergeladen ✓" : "Steuerberater-CSV exportieren"}
        </button>
      </header>

      {/* Staff monthly hours & Minijob cap */}
      <section className="spa-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[rgba(31,45,40,0.07)] flex items-center justify-between">
          <h2 className="text-base font-bold text-ink-primary">Monatsstunden im Team</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1 text-xs font-semibold text-sage">
            <CheckCircleIcon className="w-3.5 h-3.5" />
            Bereit für Monatsabschluss
          </span>
        </div>
        <div className="divide-y divide-[rgba(31,45,40,0.06)]">
          {staff.map((member) => {
            const monthlyTarget = member.weeklyTargetHours * 4.33;
            const ratio = Math.min(100, Math.round((member.monthlyHoursWorked / monthlyTarget) * 100));
            const minijobPct =
              member.minijobEarnedEur !== undefined
                ? Math.round((member.minijobEarnedEur / MINIJOB_CAP_EUR) * 100)
                : null;
            return (
              <div
                key={member.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StaffAvatar initials={member.initials} tone={member.avatarTone} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-primary">{member.name}</p>
                    <p className="text-xs text-ink-secondary">
                      {member.roleLabel} · Soll {member.weeklyTargetHours} Std/Woche
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-1.5 sm:w-64">
                  <div className="flex items-center justify-between sm:justify-end gap-3 text-xs">
                    <span className="font-bold text-ink-primary tabular-nums">
                      {member.monthlyHoursWorked.toFixed(1).replace(".", ",")} Std
                    </span>
                    {minijobPct !== null && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          minijobPct >= 85
                            ? "bg-peach-soft text-peach-deep"
                            : "bg-sage-soft text-sage"
                        }`}
                      >
                        Minijob: {member.minijobEarnedEur} € / {MINIJOB_CAP_EUR} € ({minijobPct}%)
                      </span>
                    )}
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className={`h-full rounded-full ${
                        minijobPct !== null && minijobPct >= 85 ? "bg-peach" : "bg-sage"
                      }`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Immutable Audit Log */}
      <section className="spa-card p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-ink-primary">Änderungsprotokoll (Audit-Log)</h2>
          <p className="text-xs text-ink-secondary">
            Unveränderliche Dokumentation aller manuellen Zeit- & Schichtkorrekturen inkl. Begründung
          </p>
        </div>
        <ul className="space-y-3">
          {auditEntries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-[16px] border border-[rgba(31,45,40,0.07)] bg-canvas/60 px-4 py-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink-primary">{entry.summary}</span>
                <span className="text-[11px] font-medium text-ink-muted tabular-nums">
                  {entry.timestampUtc.slice(0, 10)} · {formatBerlinTime(entry.timestampUtc)} Uhr
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary">
                Begründung: „{entry.reason}“
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Mitarbeiterin: {entry.targetStaffName} · Freigabe: {entry.approvedBy}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
