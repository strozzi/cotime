import { getHolidays } from "feiertagejs";
import { eachDay, isWeekend, yearOf, type DateKey } from "./dates.js";

export const BUNDESLAENDER = [
  "BW",
  "BY",
  "BE",
  "BB",
  "HB",
  "HE",
  "HH",
  "MV",
  "NI",
  "NW",
  "RP",
  "SL",
  "SN",
  "ST",
  "SH",
  "TH",
] as const;
export type Bundesland = (typeof BUNDESLAENDER)[number];

/** Practice location region: a Bundesland, or the Augsburg city region (BY + Friedensfest). */
export type HolidayRegion = Bundesland | "AUGSBURG";

/**
 * A row of the practice's `public_holidays` table. `dayFraction` REPLACES the statutory value
 * for that date: 1 = full holiday, 0.5 = half day (24/31 Dec), 0 = not a holiday for this practice
 * (e.g. Mariä Himmelfahrt in a Protestant Bavarian municipality).
 */
export interface HolidayOverride {
  date: DateKey;
  name?: string;
  dayFraction: number;
}

export interface HolidayInfo {
  name: string;
  /** Fraction of the day that is a holiday (0 < f ≤ 1). */
  dayFraction: number;
}

export type DateRange = { start: DateKey; end: DateKey };

const cache = new Map<string, Map<DateKey, string>>();

function statutoryHolidays(year: number, region: HolidayRegion): Map<DateKey, string> {
  const cacheKey = `${year}:${region}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const map = new Map<DateKey, string>();
  for (const h of getHolidays(year, region)) map.set(h.dateString, h.name);
  cache.set(cacheKey, map);
  return map;
}

/** Statutory holidays (feiertagejs) for a region and year as `date → name`. */
export function statutoryHolidayNames(year: number, region: HolidayRegion): Map<DateKey, string> {
  return new Map(statutoryHolidays(year, region));
}

/** Holiday (if any) on a date after applying the practice overrides. */
export function holidayOn(
  date: DateKey,
  region: HolidayRegion,
  overrides: readonly HolidayOverride[] = [],
): HolidayInfo | undefined {
  const override = overrides.find((o) => o.date === date);
  const name = statutoryHolidays(yearOf(date), region).get(date);
  if (override) {
    if (override.dayFraction <= 0) return undefined;
    return { name: override.name ?? name ?? "Feiertag", dayFraction: override.dayFraction };
  }
  return name === undefined ? undefined : { name, dayFraction: 1 };
}

/** Standard practice override: 24 and 31 December count as half days. */
export function halfDayEveOverrides(year: number): HolidayOverride[] {
  return [
    { date: `${year}-12-24`, name: "Heiligabend", dayFraction: 0.5 },
    { date: `${year}-12-31`, name: "Silvester", dayFraction: 0.5 },
  ];
}

/** Weight of a date as a working day: 0 on weekends and full holidays, 0.5 on half days, else 1. */
export function workingDayWeight(
  date: DateKey,
  region: HolidayRegion,
  overrides: readonly HolidayOverride[] = [],
): number {
  if (isWeekend(date)) return 0;
  const holiday = holidayOn(date, region, overrides);
  return holiday ? 1 - holiday.dayFraction : 1;
}

/**
 * Vacation days deducted for an inclusive date range (BUrIG): weekends and public holidays
 * are not deducted; half-day holidays deduct 0.5.
 */
export function countVacationDays(
  range: DateRange,
  region: HolidayRegion,
  overrides: readonly HolidayOverride[] = [],
): number {
  return eachDay(range.start, range.end).reduce(
    (sum, day) => sum + workingDayWeight(day, region, overrides),
    0,
  );
}
