import { describe, expect, it } from "vitest";
import { dailyPace } from "./daily-pace";

describe("dailyPace", () => {
  it("divides by the days left, counting today", () => {
    expect(dailyPace(1000, "2026-11-25", "2026-11-16")).toBe(100);
    expect(dailyPace(500, "2026-11-25", "2026-11-25")).toBe(500);
  });
  it("is null with no money, no window, or an ended window", () => {
    expect(dailyPace(0, "2026-11-25", "2026-11-16")).toBeNull();
    expect(dailyPace(-50, "2026-11-25", "2026-11-16")).toBeNull();
    expect(dailyPace(1000, undefined, "2026-11-16")).toBeNull();
    expect(dailyPace(1000, "2026-11-15", "2026-11-16")).toBeNull();
  });
  it("rounds down to the satang", () => {
    expect(dailyPace(100, "2026-11-18", "2026-11-16")).toBe(33.33);
  });
});
