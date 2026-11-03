import { describe, expect, it } from "vitest";
import { calculateSafeToSpend, type SafeToSpendInput } from "./safe-to-spend";
import { nextDueDateISO } from "@/lib/finance-calc";

const now = new Date("2026-10-05T12:00:00+07:00");
const base: SafeToSpendInput = { currentBalance: 2000, balanceAsOf: "2026-10-01T00:00:00+07:00", safetyBuffer: 0, plannedSavings: 0, incomeDay: null, nextIncomeDate: "2026-10-15", nextIncomeAmount: 30000, bills: [], incomes: [], expenses: [], now };
describe("current cash and expected income", () => {
  it("keeps future salary out of available cash and separates the forecast", () => {
    const result = calculateSafeToSpend(base);
    expect(result.safeToSpend).toBe(2000);
    expect(result.projectedAfterIncome).toBe(32000);
    const future = calculateSafeToSpend({ ...base, incomes: [{ incomeDate: "2026-10-15", amount: 30000, incomeType: "เงินเดือน", createdAt: now.toISOString() }] });
    expect(future.liveBalance).toBe(2000);
    expect(future.expectedIncome).toBe(30000);
  });

  it("does not let refunds or other income, even large ones, complete payday", () => {
    const result = calculateSafeToSpend({ ...base, now: new Date("2026-10-15T12:00:00+07:00"), incomes: [
      { incomeDate: "2026-10-15", amount: 1, incomeType: "อื่น ๆ", createdAt: "2026-10-15T09:00:00+07:00" },
      { incomeDate: "2026-10-14", amount: 40000, incomeType: "ขายของ", createdAt: "2026-10-14T09:00:00+07:00" },
    ] });
    expect(result.expectedIncome).toBe(30000);
  });

  it("tracks partial salary without counting the received part twice in the forecast", () => {
    const result = calculateSafeToSpend({ ...base, now: new Date("2026-10-14T12:00:00+07:00"), incomes: [{ incomeDate: "2026-10-14", amount: 10000, incomeType: "เงินเดือน", createdAt: "2026-10-14T09:00:00+07:00" }] });
    expect(result.liveBalance).toBe(12000);
    expect(result.expectedIncome).toBe(20000);
    expect(result.projectedAfterIncome).toBe(32000);
  });

  it("reserves all unpaid overdue occurrences, including ones older than 30 days", () => {
    const bill = { amount: 500, dueDay: 2, isActive: true, frequency: "monthly" as const, createdAt: "2026-08-01T00:00:00Z" };
    const result = calculateSafeToSpend({ ...base, bills: [bill] });
    expect(result.upcomingBills).toBe(1500);
    expect(result.overdueBills).toBe(1500);
    expect(result.safeToSpend).toBe(500);
    expect(nextDueDateISO(bill, now)).toBe("2026-08-02");
    const paid = calculateSafeToSpend({ ...base, bills: [{ ...bill, lastPaidDueDate: "2026-09-02" }] });
    expect(paid.upcomingBills).toBe(500);
  });
});
