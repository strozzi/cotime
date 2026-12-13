export type Severity = "RED" | "AMBER" | "BLUE";

export type AlertCode =
  | "DAILY_SOFT_LIMIT"
  | "DAILY_HARD_LIMIT"
  | "MINOR_DAILY_LIMIT"
  | "AVERAGE_24W_EXCEEDED"
  | "BREAK_TOO_SHORT"
  | "BREAK_TOO_LONG"
  | "BREAK_DUE_SOON"
  | "BREAK_OVERDUE"
  | "REST_PERIOD_VIOLATION";

export interface ComplianceAlert {
  code: AlertCode;
  severity: Severity;
  message: string;
  /** Rule value that was applied/exceeded, in minutes. */
  limitMinutes: number;
  /** Observed value, in minutes. */
  actualMinutes: number;
}

/** A half-open instant interval [startUtc, endUtc). All instants are absolute (UTC). */
export interface Interval {
  startUtc: Date;
  endUtc: Date;
}

export const MS_PER_MINUTE = 60_000;

export function minutesBetween(startUtc: Date, endUtc: Date): number {
  return (endUtc.getTime() - startUtc.getTime()) / MS_PER_MINUTE;
}
