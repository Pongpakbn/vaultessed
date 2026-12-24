import { describe, expect, it } from "vitest";

import { calculateSafeToSpend, type SafeToSpendInput } from "./safe-to-spend";

// 24 Dec, payday on the 25th: bills due 26 Dec - 8 Jan are not set aside, but the card names them.
const base: SafeToSpendInput = {
  currentBalance: 85000, balanceAsOf: "2025-12-01T08:00:00+07:00", safetyBuffer: 5000, plannedSavings: 0,
  incomeDay: 25, nextIncomeDate: null, nextIncomeAmount: 45000,
  bills: [], expenses: [], incomes: [], now: new Date("2025-12-24T12:00:00+07:00"),
};
const bill = (dueDay: number, amount: number, extra = {}) => ({ amount, dueDay, isActive: true, createdAt: "2025-12-20T00:00:00+07:00", ...extra });

describe("bills due after the safe-to-spend window", () => {
  it("adds up the two weeks after payday without changing what is safe to spend", () => {
    const result = calculateSafeToSpend({ ...base, bills: [bill(1, 6500), bill(8, 100), bill(9, 7000), bill(25, 590)], installments: [{ dueDate: "2025-12-30", amount: 300 }, { dueDate: "2026-01-20", amount: 300 }] });
    expect(result.safeToSpend).toBe(80000 - 590);
    expect(result.billsAfterWindow).toEqual({ amount: 6900, through: "2026-01-08" });
  });
  it("leaves out paused and already paid bills", () => {
    const paid = bill(1, 6500, { paidPeriods: [{ dueDate: "2026-01-01", from: "2026-01-01", to: "2026-01-31", amount: 6500 }] });
    expect(calculateSafeToSpend({ ...base, bills: [paid, bill(2, 700, { isActive: false })] }).billsAfterWindow?.amount).toBe(0);
  });
  it("leaves out card bills when the balance comes from accounts, and never asks for a statement day because of a later bill", () => {
    const cardBill = bill(5, 2000, { cardAccountId: "card" });
    expect(calculateSafeToSpend({ ...base, accountsBalance: { liveBalance: 85000, unplaced: 0 }, bills: [cardBill] }).billsAfterWindow?.amount).toBe(0);
    const charge = { amount: 500, status: "confirmed" as const, expenseDate: "2025-12-10", createdAt: "2025-12-10T00:00:00Z", analysis: { accountId: "card" } as never };
    const typed = calculateSafeToSpend({ ...base, bills: [cardBill], expenses: [charge] });
    expect(typed.billsAfterWindow?.amount).toBe(2000);
    expect(typed.cardsNeedingStatementDay).toEqual([]);
  });
});
