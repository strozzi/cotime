import type { ComplianceAlert, Interval } from "./types.js";
import { minutesBetween } from "./types.js";

export const MIN_BREAK_BLOCK_MIN = 15;
export const BREAK_TOO_LONG_MIN = 90;
export const BREAK_WARNING_LEAD_MIN = 15;

interface BreakRule {
  /** Work time strictly above this many minutes requires `requiredMinutes` of break. */
  aboveMinutes: number;
  requiredMinutes: number;
}

/** ArbZG §4 (adults), highest threshold first. */
const ADULT_RULES: readonly BreakRule[] = [
  { aboveMinutes: 9 * 60, requiredMinutes: 45 },
  { aboveMinutes: 6 * 60, requiredMinutes: 30 },
];
/** JArbSchG §11 (<18), highest threshold first. */
const MINOR_RULES: readonly BreakRule[] = [
  { aboveMinutes: 6 * 60, requiredMinutes: 60 },
  { aboveMinutes: 4.5 * 60, requiredMinutes: 30 },
];

function rulesFor(isMinor: boolean): readonly BreakRule[] {
  return isMinor ? MINOR_RULES : ADULT_RULES;
}

/** Break minutes required for the given work time (work time excludes qualifying breaks). */
export function requiredBreakMinutes(workMinutes: number, isMinor: boolean): number {
  const rule = rulesFor(isMinor).find((r) => workMinutes > r.aboveMinutes);
  return rule ? rule.requiredMinutes : 0;
}

/** Longest continuous work period allowed without a break (minutes). */
export function maxContinuousWorkMinutes(isMinor: boolean): number {
  return isMinor ? 4.5 * 60 : 6 * 60;
}

/** Only blocks of at least 15 minutes count as a break (§4 S.2). */
export function qualifyingBreaks(breaks: readonly Interval[]): Interval[] {
  return breaks.filter((b) => minutesBetween(b.startUtc, b.endUtc) >= MIN_BREAK_BLOCK_MIN);
}

export interface ShiftBreakInput {
  clockInUtc: Date;
  clockOutUtc: Date;
  breaks: readonly Interval[];
  isMinor: boolean;
  /** Split shifts (geteilter Dienst) may have a single long unpaid gap. */
  isSplitShift?: boolean;
}

/** Work minutes of a shift: span minus qualifying break blocks. */
export function shiftWorkMinutes(
  input: Pick<ShiftBreakInput, "clockInUtc" | "clockOutUtc" | "breaks">,
): number {
  const span = minutesBetween(input.clockInUtc, input.clockOutUtc);
  const breakMin = qualifyingBreaks(input.breaks).reduce(
    (sum, b) => sum + minutesBetween(b.startUtc, b.endUtc),
    0,
  );
  return span - breakMin;
}

/** Evaluates a finished shift against §4 ArbZG / JArbSchG §11. */
export function checkBreaks(input: ShiftBreakInput): ComplianceAlert[] {
  const alerts: ComplianceAlert[] = [];
  const valid = qualifyingBreaks(input.breaks);
  const taken = valid.reduce((sum, b) => sum + minutesBetween(b.startUtc, b.endUtc), 0);
  const work = shiftWorkMinutes(input);
  const required = requiredBreakMinutes(work, input.isMinor);

  if (taken < required) {
    alerts.push({
      code: "BREAK_TOO_SHORT",
      severity: "RED",
      message: `Mindestens ${required} Minuten Pause erforderlich (Blöcke ab 15 Minuten).`,
      limitMinutes: required,
      actualMinutes: taken,
    });
  }

  if (!input.isSplitShift) {
    const longest = valid.reduce(
      (max, b) => Math.max(max, minutesBetween(b.startUtc, b.endUtc)),
      0,
    );
    if (longest > BREAK_TOO_LONG_MIN) {
      alerts.push({
        code: "BREAK_TOO_LONG",
        severity: "AMBER",
        message: "Pause länger als 90 Minuten; als geteilter Dienst erfassen oder prüfen.",
        limitMinutes: BREAK_TOO_LONG_MIN,
        actualMinutes: longest,
      });
    }
  }
  return alerts;
}

/**
 * Live check while clocked in: `continuousWorkMinutes` is the time worked since the last
 * qualifying break (or since clock-in). Warns 15 min before the limit (5h45m adults,
 * 4h15m minors) and raises a violation once the limit is exceeded.
 */
export function checkBreakReminder(
  continuousWorkMinutes: number,
  isMinor: boolean,
): ComplianceAlert[] {
  const limit = maxContinuousWorkMinutes(isMinor);
  if (continuousWorkMinutes > limit) {
    return [
      {
        code: "BREAK_OVERDUE",
        severity: "RED",
        message: "Pause überfällig: Höchstdauer ohne Ruhepause überschritten.",
        limitMinutes: limit,
        actualMinutes: continuousWorkMinutes,
      },
    ];
  }
  if (continuousWorkMinutes >= limit - BREAK_WARNING_LEAD_MIN) {
    return [
      {
        code: "BREAK_DUE_SOON",
        severity: "AMBER",
        message: "Bitte bald eine Pause einlegen.",
        limitMinutes: limit - BREAK_WARNING_LEAD_MIN,
        actualMinutes: continuousWorkMinutes,
      },
    ];
  }
  return [];
}
