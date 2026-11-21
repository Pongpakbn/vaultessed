import { describe, expect, it } from "vitest";
import { goalProgress } from "@/lib/savings-goal-progress";

describe("goalProgress", () => {
  it("works out the percent, the remainder and the monthly amount to reach the date", () => {
    const p = goalProgress({ targetAmount: 50000, savedAmount: 12000, targetDate: "2027-04-01" }, "2026-11-21");
    expect(p).toMatchObject({ percent: 24, remaining: 38000, done: false, monthsLeft: 6, overdue: false });
    expect(p.perMonth).toBeCloseTo(6333.34, 2);
  });
  it("has no monthly amount without a date, and none needed when done", () => {
    expect(goalProgress({ targetAmount: 1000, savedAmount: 0, targetDate: null }, "2026-11-21")).toMatchObject({ monthsLeft: null, perMonth: null });
    expect(goalProgress({ targetAmount: 1000, savedAmount: 1200, targetDate: "2027-01-01" }, "2026-11-21")).toMatchObject({ done: true, remaining: 0, perMonth: 0, percent: 120 });
  });
  it("flags a passed date and asks for the rest this month", () => {
    expect(goalProgress({ targetAmount: 1000, savedAmount: 400, targetDate: "2026-10-01" }, "2026-11-21")).toMatchObject({ overdue: true, monthsLeft: 1, perMonth: 600 });
  });
});
