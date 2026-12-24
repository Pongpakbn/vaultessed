import { describe, expect, it } from "vitest";

import { calculateSafeToSpend, type SafeToSpendInput } from "./safe-to-spend";
import type { TransactionAnalysis } from "@/types/finance";

// Typed balance of 30,000 checked at 08:00 on 24 Dec with 5,000 kept back. Entries of that day without a time may or may
// not be inside the 30,000 already.
const balanceAsOf = "2025-12-24T08:00:00+07:00";
const base: SafeToSpendInput = {
  currentBalance: 30000, balanceAsOf, safetyBuffer: 5000, plannedSavings: 0,
  incomeDay: 25, nextIncomeDate: null, nextIncomeAmount: 45000,
  bills: [], expenses: [], incomes: [], now: new Date("2025-12-24T12:00:00+07:00"),
};
const analysis = (patch: Partial<TransactionAnalysis>): TransactionAnalysis => ({ category: null, kind: "normal", accountId: null, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: balanceAsOf, ...patch });
const spent = (amount: number, patch: Partial<TransactionAnalysis> = {}) => ({ amount, status: "confirmed" as const, expenseDate: "2025-12-24", createdAt: balanceAsOf, analysis: analysis(patch) });
const received = (amount: number, patch: Partial<TransactionAnalysis> = {}) => ({ amount, incomeType: "อื่น ๆ", incomeDate: "2025-12-24", createdAt: balanceAsOf, analysis: analysis(patch) });

describe("entries that may already be in the typed balance", () => {
  it("takes an unclear expense off, so the amount is never too high", () => {
    const result = calculateSafeToSpend({ ...base, expenses: [spent(85)] });
    expect(result).toMatchObject({ safeToSpend: 24915, liveBalance: 29915, balanceReviewCount: 1, spentSinceBalance: 0, unclearExpenses: 85, status: "caution" });
  });

  it("does not add an unclear income", () => {
    const result = calculateSafeToSpend({ ...base, incomes: [received(500)] });
    expect(result).toMatchObject({ safeToSpend: 25000, balanceReviewCount: 1, receivedSinceBalance: 0, unclearIncomes: 500 });
  });

  it("uses the answer once there is one", () => {
    expect(calculateSafeToSpend({ ...base, expenses: [spent(85, { balanceTreatment: "included" })] })).toMatchObject({ safeToSpend: 25000, balanceReviewCount: 0, unclearExpenses: 0 });
    expect(calculateSafeToSpend({ ...base, expenses: [spent(85, { balanceTreatment: "after" })] })).toMatchObject({ safeToSpend: 24915, balanceReviewCount: 0, unclearExpenses: 0 });
  });

  it("gives the same amount before and after paying three overdue bill dates on the day of the balance", () => {
    const bill = { amount: 590, dueDay: 15, isActive: true, createdAt: "2025-10-01T00:00:00+07:00" };
    const before = calculateSafeToSpend({ ...base, bills: [bill] });
    const paidPeriods = ["2025-10", "2025-11", "2025-12"].map(month => ({ dueDate: `${month}-15`, amount: 590, from: `${month}-01`, to: `${month}-31` }));
    const after = calculateSafeToSpend({ ...base, bills: [{ ...bill, lastPaidDueDate: "2025-12-15", paidPeriods }], expenses: [spent(590), spent(590), spent(590)] });
    expect(before.safeToSpend).toBe(25000 - 1770);
    expect(after.safeToSpend).toBe(before.safeToSpend);
  });

  it("is never above what either answer gives, for a card charge and a card refund too", () => {
    const bill = { amount: 1500, dueDay: 25, isActive: true, createdAt: "2025-12-20T00:00:00+07:00", cardAccountId: "card" };
    const amountWith = (charge: TransactionAnalysis["balanceTreatment"], refund: TransactionAnalysis["balanceTreatment"]) => calculateSafeToSpend({
      ...base, bills: [bill], cardStatementDays: new Map([["card", 24]]),
      expenses: [spent(2000, { accountId: "card", balanceTreatment: charge })],
      incomes: [received(300, { accountId: "card", kind: "refund", balanceTreatment: refund })],
    }).safeToSpend;
    const answers = (["included", "after"] as const).flatMap(charge => (["included", "after"] as const).map(refund => amountWith(charge, refund)));
    expect(amountWith("auto", "auto")).toBe(Math.min(...answers));
  });

  it("leaves the accounts balance as it was", () => {
    const result = calculateSafeToSpend({ ...base, accountsBalance: { liveBalance: 7000, unplaced: 1 }, expenses: [spent(85)] });
    expect(result).toMatchObject({ safeToSpend: 2000, balanceReviewCount: 1, unclearExpenses: 0 });
  });
});
