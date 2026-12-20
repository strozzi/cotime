export interface BreakInterval {
  id: string;
  start: string; // HH:MM
  end: string;   // HH:MM
}

export interface WorkdayLogEntry {
  id: string;
  dateIso: string; // YYYY-MM-DD
  dateLabel: string; // e.g. "Do, 19. Dez"
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  breaks: BreakInterval[];
  source: "live" | "manual";
}

export type ComplianceSeverity = "ok" | "warning" | "violation";

export interface ComplianceIssue {
  code: "BREAK_SHORT_6H" | "BREAK_SHORT_9H" | "WORK_OVER_8H" | "WORK_OVER_10H" | "REST_UNDER_11H";
  severity: "warning" | "violation";
  title: string;
  explanation: string;
  fixHint: string;
}

export interface WorkdayComplianceResult {
  grossMinutes: number;
  breakMinutes: number;
  netMinutes: number;
  restMinutesFromPrevious: number | null;
  status: ComplianceSeverity;
  issues: ComplianceIssue[];
}

export function parseTimeToMinutes(hhmm: string): number {
  const parts = hhmm.split(":");
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesAsGermanHours(totalMinutes: number): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h} Std ${String(m).padStart(2, "0")} Min`;
}

export function formatMinutesDecimal(totalMinutes: number): string {
  return (Math.max(0, totalMinutes) / 60).toFixed(2).replace(".", ",");
}

export function computeBreakMinutes(breaks: BreakInterval[]): number {
  return breaks.reduce((sum, b) => {
    const start = parseTimeToMinutes(b.start);
    const end = parseTimeToMinutes(b.end);
    return sum + Math.max(0, end - start);
  }, 0);
}

/**
 * Evaluates a single workday against German ArbZG rules:
 * - Breaks (§4): >= 30 min when net work > 6h; >= 45 min when net work > 9h
 * - Daily work (§3): notice (warning) > 8h; clear violation > 10h
 * - Rest period (§5): >= 11h uninterrupted rest from previous day's end time
 */
export function evaluateWorkdayCompliance(
  entry: Pick<WorkdayLogEntry, "dateIso" | "startTime" | "endTime" | "breaks">,
  previousDayEntry?: Pick<WorkdayLogEntry, "dateIso" | "endTime"> | null,
): WorkdayComplianceResult {
  const startMin = parseTimeToMinutes(entry.startTime);
  const endMin = parseTimeToMinutes(entry.endTime);
  const grossMinutes = Math.max(0, endMin - startMin);
  const breakMinutes = computeBreakMinutes(entry.breaks);
  const netMinutes = Math.max(0, grossMinutes - breakMinutes);

  const issues: ComplianceIssue[] = [];

  // §4 ArbZG — Break requirements
  if (netMinutes > 9 * 60 && breakMinutes < 45) {
    const missing = 45 - breakMinutes;
    issues.push({
      code: "BREAK_SHORT_9H",
      severity: "violation",
      title: "Pause zu kurz (über 9 Stunden Arbeit)",
      explanation: `Du hast mehr als 9 Stunden gearbeitet. Gesetzlich sind dafür mindestens 45 Minuten Pause vorgeschrieben — aktuell fehlen noch ${missing} Minuten.`,
      fixHint: `Trage einfach noch ${missing} Minuten Pause nach oder passe die Pausenzeit an.`,
    });
  } else if (netMinutes > 6 * 60 && breakMinutes < 30) {
    const missing = 30 - breakMinutes;
    issues.push({
      code: "BREAK_SHORT_6H",
      severity: "violation",
      title: "Pause zu kurz (über 6 Stunden Arbeit)",
      explanation: `Bei mehr als 6 Stunden Arbeitszeit sind mindestens 30 Minuten Pause vorgeschrieben — aktuell fehlen noch ${missing} Minuten.`,
      fixHint: `Ergänze bitte die fehlenden ${missing} Minuten Pause direkt im Eintrag.`,
    });
  }

  // §3 ArbZG — Daily working time
  if (netMinutes > 10 * 60) {
    const over = netMinutes - 10 * 60;
    issues.push({
      code: "WORK_OVER_10H",
      severity: "violation",
      title: "Über 10 Stunden gearbeitet",
      explanation: `Die tägliche Höchstarbeitszeit von 10 Stunden wurde um ${formatMinutesAsGermanHours(over)} überschritten. Das ist nach dem Arbeitszeitgesetz nicht zulässig.`,
      fixHint: "Prüfe bitte Start-, End- und Pausenzeiten und korrigiere den Eintrag bei Bedarf.",
    });
  } else if (netMinutes > 8 * 60) {
    const over = netMinutes - 8 * 60;
    issues.push({
      code: "WORK_OVER_8H",
      severity: "warning",
      title: "Hinweis: Über 8 Stunden gearbeitet",
      explanation: `Du hast ${formatMinutesAsGermanHours(over)} länger als 8 Stunden gearbeitet. Bis 10 Stunden ist das erlaubt, wenn die Zeit innerhalb von 6 Monaten ausgeglichen wird.`,
      fixHint: "Kein Problem für heute — behalte einfach den Ausgleich im Blick.",
    });
  }

  // §5 ArbZG — 11-hour rest period between consecutive days
  let restMinutesFromPrevious: number | null = null;
  if (previousDayEntry) {
    const prevDate = new Date(`${previousDayEntry.dateIso}T00:00:00Z`).getTime();
    const currDate = new Date(`${entry.dateIso}T00:00:00Z`).getTime();
    const dayDiff = Math.round((currDate - prevDate) / (24 * 3600 * 1000));
    if (dayDiff >= 1 && dayDiff <= 2) {
      const prevEnd = parseTimeToMinutes(previousDayEntry.endTime);
      restMinutesFromPrevious = dayDiff * 24 * 60 - prevEnd + startMin;
      if (restMinutesFromPrevious < 11 * 60) {
        const missingRest = 11 * 60 - restMinutesFromPrevious;
        issues.push({
          code: "REST_UNDER_11H",
          severity: "violation",
          title: "Ruhezeit unter 11 Stunden",
          explanation: `Zwischen deinem letzten Feierabend (${previousDayEntry.endTime} Uhr) und dem Start (${entry.startTime} Uhr) lagen nur ${formatMinutesAsGermanHours(restMinutesFromPrevious)}. Vorgeschrieben sind mindestens 11 Stunden (es fehlen ${missingRest} Min).`,
          fixHint: "Prüfe bitte die Startzeit oder gib kurz der Praxisleitung Bescheid.",
        });
      }
    }
  }

  const status: ComplianceSeverity = issues.some((i) => i.severity === "violation")
    ? "violation"
    : issues.some((i) => i.severity === "warning")
      ? "warning"
      : "ok";

  return {
    grossMinutes,
    breakMinutes,
    netMinutes,
    restMinutesFromPrevious,
    status,
    issues,
  };
}

export function getInitialWorkdayLogs(): WorkdayLogEntry[] {
  return [
    {
      id: "log-2026-12-19",
      dateIso: "2026-12-19",
      dateLabel: "Do, 19. Dez",
      startTime: "08:00",
      endTime: "16:30",
      breaks: [{ id: "b-19-1", start: "12:00", end: "12:30" }],
      source: "live",
    },
    {
      id: "log-2026-12-18",
      dateIso: "2026-12-18",
      dateLabel: "Mi, 18. Dez",
      startTime: "08:00",
      endTime: "17:15",
      breaks: [{ id: "b-18-1", start: "12:30", end: "13:00" }],
      source: "manual",
    },
    {
      id: "log-2026-12-17",
      dateIso: "2026-12-17",
      dateLabel: "Di, 17. Dez",
      startTime: "08:00",
      endTime: "15:30",
      breaks: [{ id: "b-17-1", start: "12:00", end: "12:15" }], // 15 min break for 7h15m -> friendly warning to tap & fix!
      source: "manual",
    },
    {
      id: "log-2026-12-16",
      dateIso: "2026-12-16",
      dateLabel: "Mo, 16. Dez",
      startTime: "07:30",
      endTime: "16:00",
      breaks: [{ id: "b-16-1", start: "12:00", end: "12:30" }],
      source: "live",
    },
  ];
}

export function formatGermanShortDate(dateIso: string): string {
  const date = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateIso;
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "Europe/Berlin",
  })
    .format(date)
    .replace(",", ",");
}

export function exportWorkdayLogsToCsv(staffName: string, logs: WorkdayLogEntry[]): void {
  const sortedAsc = [...logs].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const header = [
    "Mitarbeiterin",
    "Datum",
    "Beginn",
    "Ende",
    "Pausen",
    "Pause_Min",
    "Netto_Std",
    "ArbZG_Status",
    "Hinweise",
  ].join(";");

  const rows = sortedAsc.map((entry, idx) => {
    const prev = idx > 0 ? sortedAsc[idx - 1] : null;
    const check = evaluateWorkdayCompliance(entry, prev);
    const breaksText =
      entry.breaks.length > 0
        ? entry.breaks.map((b) => `${b.start}-${b.end}`).join(" / ")
        : "Keine Pause";
    const statusLabel =
      check.status === "ok"
        ? "In Ordnung"
        : check.status === "warning"
          ? "Hinweis"
          : "Prüfen";
    const notes =
      check.issues.length > 0
        ? check.issues.map((i) => i.title).join(" | ")
        : "Alle Regeln eingehalten";

    return [
      staffName,
      entry.dateIso,
      entry.startTime,
      entry.endTime,
      breaksText,
      String(check.breakMinutes),
      formatMinutesDecimal(check.netMinutes),
      statusLabel,
      notes,
    ].join(";");
  });

  const csv = "\uFEFF" + [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ArbeitsZeit_Nachweis_${staffName.replace(/\s+/g, "_")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
