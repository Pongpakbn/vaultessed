import { describe, expect, it } from "vitest";
import { relationToBalance } from "./transaction-analysis";
import { calculateSafeToSpend, type SafeToSpendInput } from "./finance/safe-to-spend";
import { cashFlowSeries, expenseInScope, expenseListTotal, monthOpeningBalance, monthlySeries } from "./finance-calc";
import { summarizeMonth } from "./data/dashboard-core";
import { computeBudgetSummaries } from "./data/budgets";
import type { Expense, Income, TransactionAnalysis } from "../types/finance";

const anchor = "2026-10-01T12:00:00+07:00";
const now = new Date("2026-10-05T12:00:00+07:00");
const analysis = (patch: Partial<TransactionAnalysis>): TransactionAnalysis => ({ category: null, kind: "normal", accountId: null, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null, ...patch });
const expense = (patch: Partial<Expense> = {}): Expense => ({ id: "e1", userId: "u", amount: 1000, merchantName: "Store", expenseDate: "2026-10-02", category: "ช้อปปิ้ง", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "2026-10-05T13:00:00+07:00", ...patch });
const income = (patch: Partial<Income> = {}): Income => ({ id: "i1", userId: "u", amount: 5000, incomeDate: "2026-10-02", incomeType: "เงินเดือน", source: "web", note: null, createdAt: "2026-10-05T13:00:00+07:00", ...patch });
const base: SafeToSpendInput = { currentBalance: 10000, balanceAsOf: anchor, safetyBuffer: 0, plannedSavings: 0, incomeDay: null, nextIncomeDate: null, nextIncomeAmount: null, bills: [], expenses: [], incomes: [], now };

describe("statement analysis and reconciliation", () => {
  it("keeps older entries visible in the default all-month ledger", () => {
    const old = expense({ expenseDate: "2024-01-01" });
    expect(expenseInScope(old, "all")).toBe(true);
    expect(expenseInScope(old, "2026-11-01")).toBe(false);
  });
  it("requires review for same-day imports without actual time regardless of import time", () => {
    const e = expense({ expenseDate: "2026-10-01" });
    expect(relationToBalance(e, e.expenseDate, anchor, "2026-10-01")).toBe("review");
    const result = calculateSafeToSpend({ ...base, expenses: [e] });
    expect(result.balanceReviewCount).toBe(1);
    expect(result.spentSinceBalance).toBe(0);
    expect(result.status).toBe("caution");
  });
  it("uses actual transaction time or an explicit decision attached to this checkpoint", () => {
    const e = expense({ expenseDate: "2026-10-01", occurredAt: "2026-10-01T13:00:00+07:00" });
    expect(calculateSafeToSpend({ ...base, expenses: [e] }).liveBalance).toBe(9000);
    e.analysis = analysis({ balanceTreatment: "included", balanceAnchor: new Date(anchor).toISOString() });
    expect(calculateSafeToSpend({ ...base, expenses: [e] }).liveBalance).toBe(10000);
    e.occurredAt = null;
    expect(calculateSafeToSpend({ ...base, balanceAsOf: "2026-10-01T14:00:00+07:00", expenses: [e] }).balanceReviewCount).toBe(1);
  });
  it("excludes both internal transfer legs from cash, salary, reports and budget", () => {
    const e = expense({ analysis: analysis({ kind: "transfer", transferId: "t" }) });
    const i = income({ analysis: analysis({ kind: "transfer", transferId: "t" }), amount: 1000 });
    expect(calculateSafeToSpend({ ...base, expenses: [e], incomes: [i] }).liveBalance).toBe(10000);
    expect(summarizeMonth([e], [i], "2026-10-01")).toMatchObject({ monthlyIncome: 0, monthlyExpense: 0, incomeFlow: { entryCount: 0 }, expenseFlow: { entryCount: 0 } });
    expect(monthlySeries([i], [e])).toEqual([]);
    expect(cashFlowSeries(10000, [i], [e], now)).toEqual([]);
    expect(expenseListTotal([e], "all").total).toBe(1000);
  });
  it("deducts a linked refund on receipt date and uses original expense analysis category", () => {
    const e = expense({ amount: 100.1, analysis: analysis({ category: "อาหาร" }) });
    const refund = income({ amount: 40.05, analysis: analysis({ kind: "refund", refundExpenseId: e.id, refundCategory: "อาหาร" }) });
    const summary = summarizeMonth([e], [refund], "2026-10-01");
    expect(summary).toMatchObject({ monthlyIncome: 0, monthlyGrossExpense: 100.1, monthlyRefund: 40.05, monthlyExpense: 60.05, categoryExpense: [{ category: "อาหาร", total: 60.05 }] });
    const budgets = computeBudgetSummaries([{ id: "b", userId: "u", amount: 100, category: "อาหาร", monthStart: "2026-10-01" }], [e], "2026-10-01", [refund]);
    expect(budgets[0].spentAmount).toBe(60.05);
    expect(calculateSafeToSpend({ ...base, expenses: [e], incomes: [refund] }).liveBalance).toBeCloseTo(9939.95);
    const nextMonth = { ...refund, incomeDate: "2026-11-02" };
    expect(summarizeMonth([e], [nextMonth], "2026-10-01").monthlyExpense).toBe(100.1);
    expect(summarizeMonth([e], [nextMonth], "2026-11-01").monthlyExpense).toBe(-40.05);
  });
  it("ignores future entries and anchors the final chart point to live cash", () => {
    const es = [expense(), expense({ id: "future", amount: 900, expenseDate: "2026-10-10" })];
    const ins = [income(), income({ id: "future", amount: 8000, incomeDate: "2026-10-20" })];
    const live = calculateSafeToSpend({ ...base, expenses: es, incomes: ins }).liveBalance;
    const opening = monthOpeningBalance(live, ins, es, now);
    const series = cashFlowSeries(opening, ins, es, now);
    expect(series.at(-1)?.endBalance).toBe(live);
    expect(series.map(r => r.date)).toEqual(["2026-10-02"]);
  });
});
