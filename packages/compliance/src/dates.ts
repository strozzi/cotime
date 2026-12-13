/** Calendar date key `YYYY-MM-DD` (a civil date, no time zone). */
export type DateKey = string;

const DAY_MS = 24 * 60 * 60 * 1000;

export function toUtcMs(key: DateKey): number {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

export function fromUtcMs(ms: number): DateKey {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDaysToKey(key: DateKey, days: number): DateKey {
  return fromUtcMs(toUtcMs(key) + days * DAY_MS);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(key: DateKey): number {
  return new Date(toUtcMs(key)).getUTCDay();
}

export function isWeekend(key: DateKey): boolean {
  const w = weekdayOf(key);
  return w === 0 || w === 6;
}

export function yearOf(key: DateKey): number {
  return Number(key.slice(0, 4));
}

/** Inclusive list of date keys from start to end. Empty if end < start. */
export function eachDay(startKey: DateKey, endKey: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let ms = toUtcMs(startKey); ms <= toUtcMs(endKey); ms += DAY_MS) out.push(fromUtcMs(ms));
  return out;
}
