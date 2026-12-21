import { describe, expect, it } from "vitest";
import { summarizeMonth } from "@/domain/finance/snapshot";
import type { Expense, Income } from "@/types/finance";

const USER_ID = "11111111-1111-1111-1111-111111111111";

const expense = (expenseDate: string, amount: number): Expense => ({
  id: `${expenseDate}-${amount}`,
  userId: USER_ID,
  amount,
  merchantName: null,
  expenseDate,
  category: "อาหาร",
  paymentMethod: null,
  source: "web",
  status: "confirmed",
  note: null,
  createdAt: `${expenseDate}T00:00:00.000Z`,
});

const income = (incomeDate: string, amount: number, over: Partial<Income> = {}): Income => ({
  id: `${incomeDate}-${amount}`,
  userId: USER_ID,
  amount,
  incomeDate,
  incomeType: "เงินเดือน",
  source: "web",
  note: null,
  createdAt: `${incomeDate}T00:00:00.000Z`,
  ...over,
});

describe("snapshot summarizeMonth edge cases", () => {
  it("attributes early Thai holiday salary (Dec 23 when incomeDay=25) to the Jan cycle instead of doubling Dec", () => {
    const incomes = [
      income("2026-11-25", 45000),
      income("2026-12-23", 45000),
    ];
    const dec = summarizeMonth([], incomes, "2026-12-01", 25);
    const jan = summarizeMonth([], incomes, "2027-01-01", 25);
    expect(dec.monthlyIncome).toBe(45000);
    expect(jan.monthlyIncome).toBe(45000);
  });

  it("returns null changeRatio when previousTotal is negative (cross-cycle refund)", () => {
    const refund = income("2026-11-10", 5000, {
      analysis: {
        category: null,
        kind: "refund",
        accountId: null,
        accountName: null,
        transferId: null,
        refundExpenseId: "old",
        refundCategory: "อาหาร",
        balanceTreatment: "auto",
        balanceAnchor: null,
      },
    });
    const summary = summarizeMonth(
      [expense("2026-11-05", 1000), expense("2026-12-05", 2000)],
      [refund],
      "2026-12-01",
      null
    );
    // Previous month net expense is 1000 - 5000 = -4000; changeRatio must be null rather than an inverted negative ratio.
    expect(summary.expenseFlow.previousTotal).toBe(-4000);
    expect(summary.expenseFlow.changeRatio).toBeNull();
  });
});
