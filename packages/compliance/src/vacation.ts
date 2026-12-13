import { eachDay, isWeekend, type DateKey } from "./dates.js";
import {
  workingDayWeight,
  type DateRange,
  type HolidayOverride,
  type HolidayRegion,
} from "./holidays.js";
import type { Severity } from "./types.js";

/** Resturlaub from the previous year expires after 31 March (inclusive). */
export const CARRY_OVER_EXPIRY_MONTH_DAY = "03-31";

export interface LeaveDay {
  date: DateKey;
  /** Deducted days for that date (1, or 0.5 for half-day). */
  days: number;
}

export interface VacationLedgerInput {
  year: number;
  /** "Today": decides whether carry-over has expired. */
  asOf: DateKey;
  annualEntitlement: number;
  carryOver: number;
  /** Leave already taken (dates ≤ asOf). */
  taken: readonly LeaveDay[];
  /** Approved or requested leave still to come. */
  planned: readonly LeaveDay[];
}

export interface VacationLedger {
  carryOver: number;
  carryOverUsed: number;
  carryOverExpired: number;
  carryOverRemaining: number;
  annual: number;
  annualUsed: number;
  taken: number;
  planned: number;
  /** Days that can still be booked (annual + unexpired carry-over, minus taken and planned). */
  remaining: number;
}

const sum = (days: readonly LeaveDay[]): number => days.reduce((s, d) => s + d.days, 0);

/**
 * BUrIG ledger. Leave days are consumed in date order; carry-over is consumed first, but only
 * by days on or before 31 March of `year`. Unused carry-over is forfeited from 1 April.
 */
export function computeVacationLedger(input: VacationLedgerInput): VacationLedger {
  const expiry: DateKey = `${input.year}-${CARRY_OVER_EXPIRY_MONTH_DAY}`;
  const all = [...input.taken, ...input.planned].sort((a, b) => a.date.localeCompare(b.date));

  let carryLeft = input.carryOver;
  let carryUsed = 0;
  let annualUsed = 0;
  for (const day of all) {
    let need = day.days;
    if (day.date <= expiry && carryLeft > 0) {
      const fromCarry = Math.min(carryLeft, need);
      carryLeft -= fromCarry;
      carryUsed += fromCarry;
      need -= fromCarry;
    }
    annualUsed += need;
  }

  const expired = input.asOf > expiry;
  const carryOverExpired = expired ? carryLeft : 0;
  const carryOverRemaining = expired ? 0 : carryLeft;
  return {
    carryOver: input.carryOver,
    carryOverUsed: carryUsed,
    carryOverExpired,
    carryOverRemaining,
    annual: input.annualEntitlement,
    annualUsed,
    taken: sum(input.taken),
    planned: sum(input.planned),
    remaining: input.annualEntitlement - annualUsed + carryOverRemaining,
  };
}

export interface AbsenceRange extends DateRange {
  employeeId: string;
}

export interface CoverageInput {
  /** Employees counted towards coverage (e.g. all active staff of a location). */
  employeeIds: readonly string[];
  absences: readonly AbsenceRange[];
  /** Minimum number of employees that must be present on a working day. */
  minCoverage: number;
  range: DateRange;
  region: HolidayRegion;
  overrides?: readonly HolidayOverride[];
}

export interface CoverageAlert {
  code: "UNDERSTAFFED_COVERAGE";
  severity: Severity;
  date: DateKey;
  available: number;
  required: number;
}

/** Flags every working day in `range` where fewer than `minCoverage` employees are present. */
export function detectUnderstaffedDays(input: CoverageInput): CoverageAlert[] {
  const alerts: CoverageAlert[] = [];
  const staff = new Set(input.employeeIds);
  for (const date of eachDay(input.range.start, input.range.end)) {
    if (isWeekend(date)) continue;
    if (workingDayWeight(date, input.region, input.overrides) === 0) continue;
    const absent = new Set(
      input.absences
        .filter((a) => staff.has(a.employeeId) && a.start <= date && date <= a.end)
        .map((a) => a.employeeId),
    );
    const available = staff.size - absent.size;
    if (available < input.minCoverage) {
      alerts.push({
        code: "UNDERSTAFFED_COVERAGE",
        severity: "AMBER",
        date,
        available,
        required: input.minCoverage,
      });
    }
  }
  return alerts;
}
