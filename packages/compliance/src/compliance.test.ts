import { describe, expect, it } from "vitest";
import {
  berlinDateKey,
  checkBreakReminder,
  checkBreaks,
  checkDailyHours,
  checkRestPeriod,
  checkRollingAverage,
  maxContinuousWorkMinutes,
  requiredBreakMinutes,
  rollingAverageMinutesPerWerktag,
  shiftWorkMinutes,
  type AlertCode,
  type Interval,
} from "./index.js";

const H = 60;
const codes = (a: { code: AlertCode }[]): AlertCode[] => a.map((x) => x.code);
const d = (iso: string): Date => new Date(iso);
const brk = (startIso: string, endIso: string): Interval => ({
  startUtc: d(startIso),
  endUtc: d(endIso),
});

describe("§3 daily hours", () => {
  const cases: [string, number, boolean, AlertCode[], string[]][] = [
    ["7h adult", 7 * H, false, [], []],
    ["exactly 8h adult", 8 * H, false, [], []],
    ["8h01 adult", 8 * H + 1, false, ["DAILY_SOFT_LIMIT"], ["AMBER"]],
    ["exactly 10h adult", 10 * H, false, ["DAILY_SOFT_LIMIT"], ["AMBER"]],
    ["10h01 adult", 10 * H + 1, false, ["DAILY_HARD_LIMIT"], ["RED"]],
    ["exactly 8h minor", 8 * H, true, [], []],
    ["8h01 minor", 8 * H + 1, true, ["MINOR_DAILY_LIMIT"], ["RED"]],
  ];
  it.each(cases)("%s", (_n, minutes, minor, expectedCodes, severities) => {
    const alerts = checkDailyHours(minutes, minor);
    expect(codes(alerts)).toEqual(expectedCodes);
    expect(alerts.map((a) => a.severity)).toEqual(severities);
  });
});

describe("§3 24-week rolling average", () => {
  // 2026-06-30 is a Tuesday; window = 168 days = 24 full weeks (144 Werktage).
  const end = "2026-06-30";
  const fill = (perDay: number, weekdays: number[]): Record<string, number> => {
    const out: Record<string, number> = {};
    const endMs = Date.UTC(2026, 5, 30);
    for (let i = 0; i < 168; i++) {
      const day = new Date(endMs - i * 86_400_000);
      if (weekdays.includes(day.getUTCDay())) out[day.toISOString().slice(0, 10)] = perDay;
    }
    return out;
  };

  it("5×8h/week → 6.67h per Werktag, compliant", () => {
    const m = fill(8 * H, [1, 2, 3, 4, 5]);
    expect(rollingAverageMinutesPerWerktag(m, end)).toBeCloseTo((8 * H * 5) / 6, 5);
    expect(checkRollingAverage(m, end)).toEqual([]);
  });

  it("exactly 8h on every Werktag is compliant (boundary)", () => {
    expect(checkRollingAverage(fill(8 * H, [1, 2, 3, 4, 5, 6]), end)).toEqual([]);
  });

  it("5×10h/week → 8.33h per Werktag is a violation", () => {
    const alerts = checkRollingAverage(fill(10 * H, [1, 2, 3, 4, 5]), end);
    expect(codes(alerts)).toEqual(["AVERAGE_24W_EXCEEDED"]);
    expect(alerts[0]?.severity).toBe("RED");
  });

  it("Sunday work does not add Werktage to the divisor", () => {
    const m = fill(8 * H, [0]);
    expect(rollingAverageMinutesPerWerktag(m, end)).toBeCloseTo((24 * 8 * H) / 144, 5);
  });
});

describe("§4 required break", () => {
  const cases: [string, number, boolean, number][] = [
    ["exactly 6h adult", 6 * H, false, 0],
    ["6h01 adult", 6 * H + 1, false, 30],
    ["exactly 9h adult", 9 * H, false, 30],
    ["9h01 adult", 9 * H + 1, false, 45],
    ["exactly 4.5h minor", 4.5 * H, true, 0],
    ["4.5h+1 minor", 4.5 * H + 1, true, 30],
    ["exactly 6h minor", 6 * H, true, 30],
    ["6h01 minor", 6 * H + 1, true, 60],
  ];
  it.each(cases)("%s", (_n, minutes, minor, expected) => {
    expect(requiredBreakMinutes(minutes, minor)).toBe(expected);
  });
  it("max continuous work", () => {
    expect(maxContinuousWorkMinutes(false)).toBe(360);
    expect(maxContinuousWorkMinutes(true)).toBe(270);
  });
});

describe("§4 checkBreaks", () => {
  const base = { clockInUtc: d("2026-05-04T06:00:00Z"), isMinor: false };

  it("exactly 6h work without break is compliant", () => {
    expect(checkBreaks({ ...base, clockOutUtc: d("2026-05-04T12:00:00Z"), breaks: [] })).toEqual(
      [],
    );
  });

  it("6h30 span with a 30 min break (6h work) is compliant", () => {
    const alerts = checkBreaks({
      ...base,
      clockOutUtc: d("2026-05-04T12:30:00Z"),
      breaks: [brk("2026-05-04T09:00:00Z", "2026-05-04T09:30:00Z")],
    });
    expect(alerts).toEqual([]);
  });

  it("7h span without break → BREAK_TOO_SHORT (RED)", () => {
    const alerts = checkBreaks({ ...base, clockOutUtc: d("2026-05-04T13:00:00Z"), breaks: [] });
    expect(codes(alerts)).toEqual(["BREAK_TOO_SHORT"]);
    expect(alerts[0]?.severity).toBe("RED");
    expect(alerts[0]?.limitMinutes).toBe(30);
  });

  it("two 15 min blocks satisfy the 30 min requirement", () => {
    const alerts = checkBreaks({
      ...base,
      clockOutUtc: d("2026-05-04T13:30:00Z"),
      breaks: [
        brk("2026-05-04T09:00:00Z", "2026-05-04T09:15:00Z"),
        brk("2026-05-04T11:00:00Z", "2026-05-04T11:15:00Z"),
      ],
    });
    expect(alerts).toEqual([]);
  });

  it("blocks under 15 min do not count as break", () => {
    const alerts = checkBreaks({
      ...base,
      clockOutUtc: d("2026-05-04T13:00:00Z"),
      breaks: [
        brk("2026-05-04T09:00:00Z", "2026-05-04T09:14:00Z"),
        brk("2026-05-04T11:00:00Z", "2026-05-04T11:14:00Z"),
      ],
    });
    expect(codes(alerts)).toEqual(["BREAK_TOO_SHORT"]);
  });

  it("9h30 span: 30 min is not enough, 45 min is", () => {
    const out = d("2026-05-04T16:30:00Z");
    const short = checkBreaks({
      ...base,
      clockOutUtc: out,
      breaks: [brk("2026-05-04T10:00:00Z", "2026-05-04T10:30:00Z")],
    });
    expect(short[0]?.limitMinutes).toBe(45);
    const ok = checkBreaks({
      ...base,
      clockOutUtc: out,
      breaks: [brk("2026-05-04T10:00:00Z", "2026-05-04T10:45:00Z")],
    });
    expect(ok).toEqual([]);
  });

  it("minor needs 30 min after 4.5h and 60 min after 6h", () => {
    const minor = { ...base, isMinor: true };
    expect(
      codes(checkBreaks({ ...minor, clockOutUtc: d("2026-05-04T11:00:00Z"), breaks: [] })),
    ).toEqual(["BREAK_TOO_SHORT"]);
    const sixh30 = checkBreaks({
      ...minor,
      clockOutUtc: d("2026-05-04T13:00:00Z"),
      breaks: [brk("2026-05-04T09:00:00Z", "2026-05-04T09:30:00Z")],
    });
    expect(sixh30[0]?.limitMinutes).toBe(60);
  });

  it("break of exactly 90 min is fine; 91 min is BREAK_TOO_LONG unless split shift", () => {
    const out = d("2026-05-04T16:00:00Z");
    const b90 = [brk("2026-05-04T10:00:00Z", "2026-05-04T11:30:00Z")];
    const b91 = [brk("2026-05-04T10:00:00Z", "2026-05-04T11:31:00Z")];
    expect(checkBreaks({ ...base, clockOutUtc: out, breaks: b90 })).toEqual([]);
    const long = checkBreaks({ ...base, clockOutUtc: out, breaks: b91 });
    expect(codes(long)).toEqual(["BREAK_TOO_LONG"]);
    expect(long[0]?.severity).toBe("AMBER");
    expect(checkBreaks({ ...base, clockOutUtc: out, breaks: b91, isSplitShift: true })).toEqual([]);
  });

  it("shiftWorkMinutes subtracts only qualifying breaks", () => {
    expect(
      shiftWorkMinutes({
        clockInUtc: d("2026-05-04T06:00:00Z"),
        clockOutUtc: d("2026-05-04T14:00:00Z"),
        breaks: [
          brk("2026-05-04T10:00:00Z", "2026-05-04T10:30:00Z"),
          brk("2026-05-04T11:00:00Z", "2026-05-04T11:10:00Z"),
        ],
      }),
    ).toBe(450);
  });
});

describe("§4 break reminder", () => {
  const cases: [string, number, boolean, AlertCode[], string[]][] = [
    ["5h44 adult", 5 * H + 44, false, [], []],
    ["5h45 adult", 5 * H + 45, false, ["BREAK_DUE_SOON"], ["AMBER"]],
    ["exactly 6h adult", 6 * H, false, ["BREAK_DUE_SOON"], ["AMBER"]],
    ["6h01 adult", 6 * H + 1, false, ["BREAK_OVERDUE"], ["RED"]],
    ["4h14 minor", 4 * H + 14, true, [], []],
    ["4h15 minor", 4 * H + 15, true, ["BREAK_DUE_SOON"], ["AMBER"]],
    ["4h31 minor", 4 * H + 31, true, ["BREAK_OVERDUE"], ["RED"]],
  ];
  it.each(cases)("%s", (_n, minutes, minor, expectedCodes, severities) => {
    const alerts = checkBreakReminder(minutes, minor);
    expect(codes(alerts)).toEqual(expectedCodes);
    expect(alerts.map((a) => a.severity)).toEqual(severities);
  });
});

describe("§5 rest period", () => {
  const out = d("2026-05-04T20:00:00Z");
  it("10h59 rest violates", () => {
    const alerts = checkRestPeriod(out, d("2026-05-05T06:59:00Z"));
    expect(codes(alerts)).toEqual(["REST_PERIOD_VIOLATION"]);
    expect(alerts[0]?.severity).toBe("RED");
  });
  it("exactly 11h rest is compliant", () => {
    expect(checkRestPeriod(out, d("2026-05-05T07:00:00Z"))).toEqual([]);
  });
});

describe("Europe/Berlin DST days (computation is on absolute instants)", () => {
  it("spring forward 2026-03-29: Sat 22:00 CET → Sun 06:00 CEST is 7h, not 8h", () => {
    const inUtc = d("2026-03-28T21:00:00Z"); // 22:00 CET
    const outUtc = d("2026-03-29T04:00:00Z"); // 06:00 CEST
    const work = shiftWorkMinutes({ clockInUtc: inUtc, clockOutUtc: outUtc, breaks: [] });
    expect(work).toBe(7 * H);
    expect(checkDailyHours(work, false)).toEqual([]);
    expect(
      checkBreaks({ clockInUtc: inUtc, clockOutUtc: outUtc, breaks: [], isMinor: false }),
    ).toHaveLength(1);
  });

  it("fall back 2026-10-25: Sat 22:00 CEST → Sun 06:00 CET is 9h, not 8h", () => {
    const inUtc = d("2026-10-24T20:00:00Z"); // 22:00 CEST
    const outUtc = d("2026-10-25T05:00:00Z"); // 06:00 CET
    const work = shiftWorkMinutes({ clockInUtc: inUtc, clockOutUtc: outUtc, breaks: [] });
    expect(work).toBe(9 * H);
    expect(codes(checkDailyHours(work, false))).toEqual(["DAILY_SOFT_LIMIT"]);
  });

  it("rest across the DST change counts real elapsed time", () => {
    // Out 22:00 CET Sat 28 Mar; in 09:00 CEST Sun 29 Mar = 10h real rest (11h wall clock).
    const alerts = checkRestPeriod(d("2026-03-28T21:00:00Z"), d("2026-03-29T07:00:00Z"));
    expect(codes(alerts)).toEqual(["REST_PERIOD_VIOLATION"]);
  });

  it("berlinDateKey groups by Berlin calendar day", () => {
    expect(berlinDateKey(d("2026-06-30T22:30:00Z"))).toBe("2026-07-01"); // 00:30 CEST
    expect(berlinDateKey(d("2026-12-31T22:59:00Z"))).toBe("2026-12-31"); // 23:59 CET
    expect(berlinDateKey(d("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  });
});
