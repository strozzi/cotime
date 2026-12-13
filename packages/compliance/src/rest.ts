import type { ComplianceAlert } from "./types.js";
import { minutesBetween } from "./types.js";

export const MIN_REST_MIN = 11 * 60;

/** ArbZG §5: at least 11h uninterrupted rest between clock-out and the next clock-in. */
export function checkRestPeriod(
  previousClockOutUtc: Date,
  nextClockInUtc: Date,
): ComplianceAlert[] {
  const rest = minutesBetween(previousClockOutUtc, nextClockInUtc);
  return rest < MIN_REST_MIN
    ? [
        {
          code: "REST_PERIOD_VIOLATION",
          severity: "RED",
          message: "Ruhezeit von mindestens 11 Stunden unterschritten (§5 ArbZG).",
          limitMinutes: MIN_REST_MIN,
          actualMinutes: rest,
        },
      ]
    : [];
}
