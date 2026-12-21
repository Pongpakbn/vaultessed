import { describe, expect, it } from "vitest";
import { currentCycleMonthStart, currentPaydayCycle, cycleDays, effectiveCycleDateForIncome, formatCycleRangeLabel, getPaydayCycleRange, isDateInCycle } from "./payday-cycle";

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

  it("labels in Buddhist years", () => {
    expect(formatCycleRangeLabel(range)).toBe("25 พ.ย. – 24 ธ.ค. 2569");
    expect(formatCycleRangeLabel(getPaydayCycleRange(2027, 1, 25))).toBe("25 ธ.ค. 2569 – 24 ม.ค. 2570");
    expect(formatCycleRangeLabel(getPaydayCycleRange(2026, 12, null))).toBe("1 ธ.ค. – 31 ธ.ค. 2569");
  });
});

describe("effectiveCycleDateForIncome", () => {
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
