import { describe, expect, it } from "vitest";
import { dailyPace, isNearWindowEnd } from "./daily-pace";

describe("dailyPace", () => {
  it("divides by the days left, counting today", () => {
    expect(dailyPace(1000, "2026-11-25", "2026-11-16")).toBe(100);
  });
  it("is null with no money, no window, or an ended window", () => {
    expect(dailyPace(0, "2026-11-25", "2026-11-16")).toBeNull();
    expect(dailyPace(-50, "2026-11-25", "2026-11-16")).toBeNull();
    expect(dailyPace(1000, undefined, "2026-11-16")).toBeNull();
    expect(dailyPace(1000, "2026-11-15", "2026-11-16")).toBeNull();
  });
  it("rounds down to the satang", () => {
    expect(dailyPace(100, "2026-11-21", "2026-11-16")).toBe(16.66);
  });
  it("is null in the last 3 days, counting today: the whole amount over so few days reads as money to burn", () => {
    expect(dailyPace(1000, "2026-11-25", "2026-11-22")).toBe(250);
    for (const today of ["2026-11-23", "2026-11-24", "2026-11-25"]) {
      expect(dailyPace(1000, "2026-11-25", today)).toBeNull();
      expect(isNearWindowEnd("2026-11-25", today)).toBe(true);
    }
    expect(isNearWindowEnd("2026-11-25", "2026-11-22")).toBe(false);
    expect(isNearWindowEnd("2026-11-25", "2026-11-26")).toBe(false);
    expect(isNearWindowEnd(undefined, "2026-11-25")).toBe(false);
  });
});
