import type { ComplianceAlert } from "./types.js";
import { MS_PER_MINUTE } from "./types.js";

/** ArbZG §3 / JArbSchG §8 limits, in minutes. */
export const DAILY_SOFT_LIMIT_MIN = 8 * 60;
export const DAILY_HARD_LIMIT_MIN = 10 * 60;
export const MINOR_DAILY_LIMIT_MIN = 8 * 60;
export const AVERAGE_WINDOW_WEEKS = 24;
export const AVERAGE_LIMIT_MIN = 8 * 60;

/**
 * Daily working-time check (ArbZG §3). Values equal to a limit are compliant:
 * only strictly more than the limit raises an alert.
 * Minors (<18, JArbSchG §8): more than 8h is a statutory violation (RED).
 * Adults: >8h is a soft warning (AMBER), >10h a violation (RED).
 */
export function checkDailyHours(workedMinutes: number, isMinor: boolean): ComplianceAlert[] {
  if (isMinor) {
    return workedMinutes > MINOR_DAILY_LIMIT_MIN
      ? [
          {
            code: "MINOR_DAILY_LIMIT",
            severity: "RED",
            message: "Jugendliche dürfen höchstens 8 Stunden täglich arbeiten.",
            limitMinutes: MINOR_DAILY_LIMIT_MIN,
            actualMinutes: workedMinutes,
          },
        ]
      : [];
  }
  if (workedMinutes > DAILY_HARD_LIMIT_MIN) {
    return [
      {
        code: "DAILY_HARD_LIMIT",
        severity: "RED",
        message: "Tägliche Höchstarbeitszeit von 10 Stunden überschritten (§3 ArbZG).",
        limitMinutes: DAILY_HARD_LIMIT_MIN,
        actualMinutes: workedMinutes,
      },
    ];
  }
  if (workedMinutes > DAILY_SOFT_LIMIT_MIN) {
    return [
      {
        code: "DAILY_SOFT_LIMIT",
        severity: "AMBER",
        message:
          "Regelarbeitszeit von 8 Stunden überschritten; Ausgleich innerhalb von 24 Wochen nötig.",
        limitMinutes: DAILY_SOFT_LIMIT_MIN,
        actualMinutes: workedMinutes,
      },
    ];
  }
  return [];
}

/** Calendar day key `YYYY-MM-DD` of an instant in Europe/Berlin. */
export function berlinDateKey(instantUtc: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instantUtc);
  return parts;
}

function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const t = Date.UTC(y, m - 1, d) + days * 24 * 60 * MS_PER_MINUTE;
  return new Date(t).toISOString().slice(0, 10);
}

function isSunday(dateKey: string): boolean {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay() === 0;
}

/**
 * Rolling 24-week average (ArbZG §3 S.2): worked minutes in the 168 days ending on
 * `endDateKey` (inclusive) divided by the number of Werktage (Mon–Sat) in that window.
 * `minutesByDay` is keyed by Europe/Berlin calendar day (`YYYY-MM-DD`).
 */
export function rollingAverageMinutesPerWerktag(
  minutesByDay: Readonly<Record<string, number>>,
  endDateKey: string,
): number {
  const days = AVERAGE_WINDOW_WEEKS * 7;
  let total = 0;
  let werktage = 0;
  for (let i = 0; i < days; i++) {
    const key = addDays(endDateKey, -i);
    total += minutesByDay[key] ?? 0;
    if (!isSunday(key)) werktage += 1;
  }
  return total / werktage;
}

export function checkRollingAverage(
  minutesByDay: Readonly<Record<string, number>>,
  endDateKey: string,
): ComplianceAlert[] {
  const avg = rollingAverageMinutesPerWerktag(minutesByDay, endDateKey);
  return avg > AVERAGE_LIMIT_MIN
    ? [
        {
          code: "AVERAGE_24W_EXCEEDED",
          severity: "RED",
          message:
            "Durchschnittliche Arbeitszeit über 24 Wochen überschreitet 8 Stunden pro Werktag.",
          limitMinutes: AVERAGE_LIMIT_MIN,
          actualMinutes: avg,
        },
      ]
    : [];
}
