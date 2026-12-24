import { describe, expect, it } from "vitest";
import { currentCycleMonthStart, currentPaydayCycle, cycleDays, cyclePeriodLabel, effectiveCycleDateForIncome, formatCycleRangeLabel, getPaydayCycleRange, isDateInCycle, monthToOpen, newestMonthWithRows, otherCycleNote } from "./payday-cycle";

describe("getPaydayCycleRange", () => {
  it("closes the cycle in the named month: 25 Nov - 24 Dec for December", () => {
    expect(getPaydayCycleRange(2026, 12, 25)).toEqual({ start: "2026-11-25", end: "2026-12-24" });
  });

  it.each([null, undefined, 0, 1])("uses the calendar month when incomeDay is %s", incomeDay => {
    expect(getPaydayCycleRange(2026, 12, incomeDay)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("crosses the year end in January", () => {
    expect(getPaydayCycleRange(2027, 1, 25)).toEqual({ start: "2026-12-25", end: "2027-01-24" });
  });

  it("clamps incomeDay 31 to the end of short months and keeps cycles touching", () => {
    expect(getPaydayCycleRange(2027, 2, 31)).toEqual({ start: "2027-01-31", end: "2027-02-27" });
    expect(getPaydayCycleRange(2027, 3, 31)).toEqual({ start: "2027-02-28", end: "2027-03-30" });
    expect(getPaydayCycleRange(2028, 2, 31)).toEqual({ start: "2028-01-31", end: "2028-02-28" });
    expect(getPaydayCycleRange(2028, 3, 31)).toEqual({ start: "2028-02-29", end: "2028-03-30" });
    expect(getPaydayCycleRange(2027, 4, 31)).toEqual({ start: "2027-03-31", end: "2027-04-29" });
  });
});

describe("currentPaydayCycle", () => {
  it("stays in the same month before payday and moves to the next one on payday", () => {
    expect(currentPaydayCycle("2026-12-24", 25)).toEqual({ year: 2026, month: 12 });
    expect(currentPaydayCycle("2026-12-25", 25)).toEqual({ year: 2027, month: 1 });
    expect(currentPaydayCycle("2026-12-17", 25)).toEqual({ year: 2026, month: 12 });
  });

  it("is the calendar month without an incomeDay", () => {
    expect(currentPaydayCycle("2026-12-31", null)).toEqual({ year: 2026, month: 12 });
  });
});

describe("currentCycleMonthStart", () => {
  it("names the month the current cycle closes in", () => {
    expect(currentCycleMonthStart("2026-12-26", 25)).toBe("2027-01-01");
    expect(currentCycleMonthStart("2026-12-17", 25)).toBe("2026-12-01");
    expect(currentCycleMonthStart("2026-12-26", null)).toBe("2026-12-01");
  });
});

describe("monthToOpen", () => {
  const months = ["2027-01-01", "2026-12-01", "2026-11-01", "2026-10-01"];

  it("is the newest month with rows when the current one has none", () => {
    expect(monthToOpen(["2026-10-02", "2026-11-20"], "2026-12-01", months, 25)).toBe("2026-11-01");
    expect(monthToOpen(["2026-10-02"], "2026-12-01", months, null)).toBe("2026-10-01");
  });

  it("is every month when the filter does not offer that one", () => {
    expect(monthToOpen(["2024-03-02"], "2026-12-01", months, null)).toBe("all");
  });

  it("is null when there is nothing better to show", () => {
    expect(monthToOpen([], "2026-12-01", months, 25)).toBeNull();
    expect(monthToOpen(["2026-11-28"], "2026-12-01", months, 25)).toBeNull(); // already in the current cycle
  });
});

describe("newestMonthWithRows", () => {
  it("names the cycle of the latest date, not its calendar month", () => {
    expect(newestMonthWithRows(["2026-11-28", "2026-10-02"], 25)).toBe("2026-12-01");
    expect(newestMonthWithRows(["2026-11-20", "2026-10-02"], 25)).toBe("2026-11-01");
  });

  it("is the calendar month without an incomeDay, and null without rows", () => {
    expect(newestMonthWithRows(["2026-10-02", "2026-11-28"], null)).toBe("2026-11-01");
    expect(newestMonthWithRows([], 25)).toBeNull();
  });
});

describe("isDateInCycle, cycleDays, formatCycleRangeLabel", () => {
  const range = getPaydayCycleRange(2026, 12, 25);

  it("includes both ends", () => {
    expect(isDateInCycle("2026-11-25", range)).toBe(true);
    expect(isDateInCycle("2026-12-24", range)).toBe(true);
    expect(isDateInCycle("2026-11-24", range)).toBe(false);
    expect(isDateInCycle("2026-12-25", range)).toBe(false);
  });

  it("lists every day", () => {
    const days = cycleDays(range);
    expect(days).toHaveLength(30);
    expect(days[0]).toBe("2026-11-25");
    expect(days.at(-1)).toBe("2026-12-24");
  });

  it("labels in Gregorian years", () => {
    expect(formatCycleRangeLabel(range)).toBe("25 Nov – 24 Dec 2026");
    expect(formatCycleRangeLabel(getPaydayCycleRange(2027, 1, 25))).toBe("25 Dec 2026 – 24 Jan 2027");
    expect(formatCycleRangeLabel(getPaydayCycleRange(2026, 12, null))).toBe("1 Dec – 31 Dec 2026");
  });
});

describe("effectiveCycleDateForIncome", () => {
  it("shifts a salary paid at the end of the month before an early-month payday", () => {
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-31", incomeType: "เงินเดือน" }, 3)).toBe("2027-01-03");
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-28", incomeType: "เงินเดือน" }, 3)).toBe("2026-12-28"); // 6 days early
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-04", incomeType: "เงินเดือน" }, 3)).toBe("2026-12-04"); // a day late
  });

  it("shifts an early Thai holiday salary (1–5 days before incomeDay) to the upcoming payday", () => {
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-23", incomeType: "เงินเดือน" }, 25)).toBe("2026-12-25");
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-20", incomeType: "เงินเดือน" }, 25)).toBe("2026-12-25");
    // 6 days early is outside the 1–5 day shift window.
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-19", incomeType: "เงินเดือน" }, 25)).toBe("2026-12-19");
    // Non-salary income is never shifted.
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-23", incomeType: "ฟรีแลนซ์" }, 25)).toBe("2026-12-23");
    // No incomeDay set: unchanged.
    expect(effectiveCycleDateForIncome({ incomeDate: "2026-12-23", incomeType: "เงินเดือน" }, null)).toBe("2026-12-23");
  });
});

describe("otherCycleNote", () => {
  const salary = { incomeDate: "2026-12-24", incomeType: "เงินเดือน" };
  const analysis = { category: null, accountId: null, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null } as const;

  it("names the cycle an early salary counts in", () => {
    expect(otherCycleNote(salary, 25)).toBe("Counted in 25 Dec 2026 – 24 Jan 2027");
  });
  it("says nothing when the row counts in the cycle of its own date", () => {
    expect(otherCycleNote({ ...salary, incomeDate: "2026-12-25" }, 25)).toBeNull();
    expect(otherCycleNote({ ...salary, incomeType: "ฟรีแลนซ์" }, 25)).toBeNull();
    expect(otherCycleNote(salary, null)).toBeNull();
  });
  it("keeps refunds and transfers on their own date", () => {
    expect(otherCycleNote({ ...salary, analysis: { ...analysis, kind: "refund" } }, 25)).toBeNull();
    expect(otherCycleNote({ ...salary, analysis: { ...analysis, kind: "transfer" } }, 25)).toBeNull();
  });
});

describe("cyclePeriodLabel", () => {
  it("names the dates of a payday cycle, across a year end too", () => {
    expect(cyclePeriodLabel(getPaydayCycleRange(2026, 12, 25))).toBe("25 Nov – 24 Dec 2026");
    expect(cyclePeriodLabel(getPaydayCycleRange(2027, 1, 25))).toBe("25 Dec 2026 – 24 Jan 2027");
  });
  it("names the month when the cycle is a calendar month", () => {
    expect(cyclePeriodLabel(getPaydayCycleRange(2026, 12, null))).toBe("Dec 2026");
    expect(cyclePeriodLabel(getPaydayCycleRange(2026, 2, 1))).toBe("Feb 2026");
  });
});
