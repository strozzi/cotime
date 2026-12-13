import { describe, expect, it } from "vitest";
import {
  BUNDESLAENDER,
  countVacationDays,
  halfDayEveOverrides,
  holidayOn,
  statutoryHolidayNames,
  workingDayWeight,
  type Bundesland,
  type HolidayOverride,
} from "./index.js";

const names = (year: number, region: Parameters<typeof statutoryHolidayNames>[1]): string[] => [
  ...statutoryHolidayNames(year, region).values(),
];

describe("statutory holidays for all 16 Bundesländer (2026)", () => {
  it("covers exactly 16 Bundesländer", () => {
    expect(BUNDESLAENDER).toHaveLength(16);
  });

  it.each(BUNDESLAENDER)("%s has the nationwide holidays", (bl) => {
    const n = names(2026, bl);
    for (const h of [
      "NEUJAHRSTAG",
      "KARFREITAG",
      "OSTERMONTAG",
      "TAG_DER_ARBEIT",
      "CHRISTIHIMMELFAHRT",
      "PFINGSTMONTAG",
      "DEUTSCHEEINHEIT",
      "ERSTERWEIHNACHTSFEIERTAG",
      "ZWEITERWEIHNACHTSFEIERTAG",
    ]) {
      expect(n).toContain(h);
    }
  });

  const counts: [Bundesland, number][] = [
    ["BW", 12],
    ["BY", 13],
    ["BE", 10],
    ["NW", 11],
  ];
  it.each(counts)("%s has %i holiday entries", (bl, count) => {
    expect(statutoryHolidayNames(2026, bl).size).toBe(count);
  });

  const regional: [string, Bundesland[]][] = [
    ["FRONLEICHNAM", ["BW", "BY", "HE", "NW", "RP", "SL"]],
    ["ALLERHEILIGEN", ["BW", "BY", "NW", "RP", "SL"]],
    ["HEILIGEDREIKOENIGE", ["BW", "BY", "ST"]],
    ["BUBETAG", ["SN"]],
    ["WELTFRAUENTAG", ["BE", "MV"]],
  ];
  it.each(regional)("%s only applies in the right Länder", (holiday, states) => {
    for (const bl of BUNDESLAENDER) {
      expect(names(2026, bl).includes(holiday)).toBe(states.includes(bl));
    }
  });

  it("Reformationstag applies in the eastern/northern Länder", () => {
    for (const bl of ["BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH"] as const) {
      expect(names(2026, bl)).toContain("REFORMATIONSTAG");
    }
    expect(names(2026, "BY")).not.toContain("REFORMATIONSTAG");
  });
});

describe("Bavaria / Augsburg (2025: 8 Aug and 15 Aug are Fridays)", () => {
  it("Mariä Himmelfahrt is a holiday in BY, not in BE", () => {
    expect(holidayOn("2025-08-15", "BY")?.name).toBe("MARIAHIMMELFAHRT");
    expect(holidayOn("2025-08-15", "BE")).toBeUndefined();
  });

  it("Augsburger Friedensfest applies only to the AUGSBURG region", () => {
    expect(holidayOn("2025-08-08", "AUGSBURG")?.name).toBe("AUGSBURGER_FRIEDENSFEST");
    expect(holidayOn("2025-08-08", "BY")).toBeUndefined();
  });

  it("practice override removes Mariä Himmelfahrt (dayFraction 0)", () => {
    const ov: HolidayOverride[] = [{ date: "2025-08-15", dayFraction: 0 }];
    expect(holidayOn("2025-08-15", "BY", ov)).toBeUndefined();
    expect(countVacationDays({ start: "2025-08-04", end: "2025-08-15" }, "BY", ov)).toBe(10);
  });

  it("vacation Mon 4 Aug – Fri 15 Aug 2025", () => {
    const range = { start: "2025-08-04", end: "2025-08-15" };
    expect(countVacationDays(range, "BE")).toBe(10);
    expect(countVacationDays(range, "BY")).toBe(9);
    expect(countVacationDays(range, "AUGSBURG")).toBe(8);
  });
});

describe("countVacationDays", () => {
  it("NRW Easter 2026: Mon 30 Mar – Fri 10 Apr excludes Karfreitag and Ostermontag", () => {
    expect(countVacationDays({ start: "2026-03-30", end: "2026-04-10" }, "NW")).toBe(8);
  });

  it("Berlin: Christi Himmelfahrt (Thu 14 May 2026) is not deducted", () => {
    expect(countVacationDays({ start: "2026-05-04", end: "2026-05-15" }, "BE")).toBe(9);
  });

  it("weekends only → 0; single weekday → 1; reversed range → 0", () => {
    expect(countVacationDays({ start: "2026-05-02", end: "2026-05-03" }, "BE")).toBe(0);
    expect(countVacationDays({ start: "2026-05-05", end: "2026-05-05" }, "BE")).toBe(1);
    expect(countVacationDays({ start: "2026-05-08", end: "2026-05-04" }, "BE")).toBe(0);
  });

  it("24/31 Dec count as half days with the standard overrides", () => {
    const range = { start: "2026-12-21", end: "2026-12-31" };
    expect(countVacationDays(range, "BE")).toBe(8);
    expect(countVacationDays(range, "BE", halfDayEveOverrides(2026))).toBe(7);
  });

  it("half-day override on a weekend stays 0", () => {
    const ov: HolidayOverride[] = [{ date: "2026-05-02", dayFraction: 0.5 }];
    expect(workingDayWeight("2026-05-02", "BE", ov)).toBe(0);
  });

  it("year boundary 28 Dec 2026 – 8 Jan 2027", () => {
    const range = { start: "2026-12-28", end: "2027-01-08" };
    const eves = [...halfDayEveOverrides(2026), ...halfDayEveOverrides(2027)];
    expect(countVacationDays(range, "BE")).toBe(9); // 10 weekdays − Neujahr
    expect(countVacationDays(range, "BE", eves)).toBe(8.5);
    expect(countVacationDays(range, "BY")).toBe(8); // also Heilige Drei Könige (Wed 6 Jan 2027)
  });

  it("override name falls back to the statutory name, then a default", () => {
    expect(holidayOn("2026-12-25", "BE", [{ date: "2026-12-25", dayFraction: 1 }])?.name).toBe(
      "ERSTERWEIHNACHTSFEIERTAG",
    );
    expect(holidayOn("2026-12-24", "BE", [{ date: "2026-12-24", dayFraction: 0.5 }])?.name).toBe(
      "Feiertag",
    );
  });
});
