import { describe, expect, it } from "vitest";
import { dailyBalanceSeries } from "@/lib/balance-ribbon";
import type { Expense, FinancialAccount, Income } from "@/types/finance";

const account = (extra: Partial<FinancialAccount> = {}) => ({ id: "a", name: "SCB", openingBalance: 1000, openingBalanceDate: "2026-11-01", kind: "bank", ...extra }) as FinancialAccount;
const analysis = { category: null, kind: "normal", accountId: "a", accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null };
const expense = (amount: number, expenseDate: string) => ({ id: `e${expenseDate}`, userId: "u", amount, merchantName: null, expenseDate, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: expenseDate, analysis }) as unknown as Expense;
const income = (amount: number, incomeDate: string) => ({ id: `i${incomeDate}`, userId: "u", amount, incomeDate, incomeType: "เงินเดือน", source: "", note: null, createdAt: incomeDate, analysis }) as unknown as Income;

describe("dailyBalanceSeries", () => {
  it("has one point per day, moving with that day's entries", () => {
    const series = dailyBalanceSeries(account(), [expense(200, "2026-11-03")], [income(500, "2026-11-04")], [], "2026-11-02", "2026-11-04");
    expect(series.map(p => p.date)).toEqual(["2026-11-02", "2026-11-03", "2026-11-04"]);
    expect(series.map(p => p.value)).toEqual([1000, 800, 1300]);
  });
  it("draws a credit card as what is owed", () => {
    const series = dailyBalanceSeries(account({ kind: "credit_card", openingBalance: 0 }), [expense(300, "2026-11-03")], [], [], "2026-11-02", "2026-11-03", true);
    expect(series.map(p => p.value)).toEqual([0, 300]);
  });
  it("is empty when the balance is unknown, and when the range is backwards", () => {
    expect(dailyBalanceSeries(account({ openingBalance: null, openingBalanceDate: null }), [], [], [], "2026-11-02", "2026-11-04")).toEqual([]);
    expect(dailyBalanceSeries(account(), [], [], [], "2026-11-05", "2026-11-04")).toEqual([]);
  });
});
