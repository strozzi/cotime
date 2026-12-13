import { describe, expect, it } from "vitest";
import { BUNDESLAND_LABELS } from "./api";
import { cn, formatMinutesAsHm, formatSignedMinutes } from "./utils";

describe("web utils and constants", () => {
  it("merges conflicting tailwind classes", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });

  it("formats durations cleanly", () => {
    expect(formatMinutesAsHm(470)).toBe("7h 50m");
    expect(formatSignedMinutes(15)).toBe("+0:15");
    expect(formatSignedMinutes(-10)).toBe("-0:10");
  });

  it("includes all 16 German Bundesländer", () => {
    expect(Object.keys(BUNDESLAND_LABELS)).toHaveLength(16);
    expect(BUNDESLAND_LABELS["BY"]).toBe("Bayern");
  });
});
