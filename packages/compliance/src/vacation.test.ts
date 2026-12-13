import { describe, expect, it } from "vitest";
import { computeVacationLedger, detectUnderstaffedDays, type LeaveDay } from "./index.js";

const day = (date: string, days = 1): LeaveDay => ({ date, days });
const base = { year: 2026, annualEntitlement: 30, carryOver: 5 };

describe("vacation ledger", () => {
  it("carry-over is consumed first and still valid on 31 March", () => {
    const l = computeVacationLedger({
      ...base,
      asOf: "2026-03-31",
      taken: [day("2026-02-02"), day("2026-02-03")],
      planned: [],
    });
    expect(l).toMatchObject({
      carryOverUsed: 2,
      carryOverRemaining: 3,
      carryOverExpired: 0,
      annualUsed: 0,
      taken: 2,
      remaining: 33,
    });
  });

  it("unused carry-over expires on 1 April", () => {
    const l = computeVacationLedger({
      ...base,
      asOf: "2026-04-01",
      taken: [day("2026-02-02"), day("2026-02-03")],
      planned: [],
    });
    expect(l).toMatchObject({ carryOverRemaining: 0, carryOverExpired: 3, remaining: 30 });
  });

  it("a day taken on 31 March still uses carry-over, 1 April does not", () => {
    const on31 = computeVacationLedger({
      ...base,
      asOf: "2026-04-01",
      taken: [day("2026-03-31")],
      planned: [],
    });
    expect(on31).toMatchObject({ carryOverUsed: 1, carryOverExpired: 4, annualUsed: 0 });
    const on01 = computeVacationLedger({
      ...base,
      asOf: "2026-04-01",
      taken: [day("2026-04-01", 2)],
      planned: [],
    });
    expect(on01).toMatchObject({
      carryOverUsed: 0,
      carryOverExpired: 5,
      annualUsed: 2,
      remaining: 28,
    });
  });

  it("carry-over runs out mid-range and spills into the annual entitlement", () => {
    const l = computeVacationLedger({
      ...base,
      asOf: "2026-03-31",
      taken: [day("2026-03-30", 4), day("2026-03-31", 2)],
      planned: [],
    });
    expect(l).toMatchObject({
      carryOverUsed: 5,
      annualUsed: 1,
      carryOverRemaining: 0,
      remaining: 29,
    });
  });

  it("planned leave reduces what remains but is reported separately", () => {
    const planned = Array.from({ length: 10 }, (_, i) =>
      day(`2026-08-${String(10 + i).padStart(2, "0")}`),
    );
    const l = computeVacationLedger({ ...base, asOf: "2026-01-15", taken: [], planned });
    expect(l).toMatchObject({
      planned: 10,
      taken: 0,
      annualUsed: 10,
      carryOverRemaining: 5,
      remaining: 25,
    });
  });

  it("supports half days", () => {
    const l = computeVacationLedger({
      ...base,
      carryOver: 0,
      asOf: "2026-12-31",
      taken: [day("2026-12-24", 0.5)],
      planned: [],
    });
    expect(l).toMatchObject({ annualUsed: 0.5, remaining: 29.5 });
  });
});

describe("UNDERSTAFFED_COVERAGE", () => {
  const staff = ["a", "b", "c"];

  it("flags only days with fewer than minCoverage present", () => {
    const alerts = detectUnderstaffedDays({
      employeeIds: staff,
      minCoverage: 2,
      region: "BE",
      range: { start: "2026-05-04", end: "2026-05-10" },
      absences: [
        { employeeId: "a", start: "2026-05-04", end: "2026-05-06" },
        { employeeId: "b", start: "2026-05-05", end: "2026-05-05" },
        { employeeId: "zzz", start: "2026-05-04", end: "2026-05-10" },
      ],
    });
    expect(alerts).toEqual([
      {
        code: "UNDERSTAFFED_COVERAGE",
        severity: "AMBER",
        date: "2026-05-05",
        available: 1,
        required: 2,
      },
    ]);
  });

  it("ignores weekends and public holidays", () => {
    const absences = staff.map((employeeId) => ({
      employeeId,
      start: "2026-04-30",
      end: "2026-05-04",
    }));
    const alerts = detectUnderstaffedDays({
      employeeIds: staff,
      minCoverage: 2,
      region: "BY",
      range: { start: "2026-04-30", end: "2026-05-04" },
      absences,
    });
    expect(alerts.map((a) => a.date)).toEqual(["2026-04-30", "2026-05-04"]); // 1 May holiday, 2–3 May weekend
  });

  it("is quiet when coverage is met exactly", () => {
    expect(
      detectUnderstaffedDays({
        employeeIds: staff,
        minCoverage: 2,
        region: "BE",
        range: { start: "2026-05-05", end: "2026-05-05" },
        absences: [{ employeeId: "a", start: "2026-05-05", end: "2026-05-05" }],
      }),
    ).toEqual([]);
  });
});
