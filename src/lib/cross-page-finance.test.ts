import { afterEach, describe, expect, it } from "vitest";
import { getDemoLedger, setDemoExpenses, setDemoIncomes, setDemoMonthBudgets } from "./demo-ledger";
import { DEMO_INCOME_DAY, demoBudgetSummaries } from "./demo-finance";
import { summarizeMonth } from "./data/dashboard-core";
import { computeBudgetSummaries } from "./data/budgets";
import { expenseListTotal, dailyExpenseSeries } from "./finance-calc";
import type { Expense } from "@/types/finance";

const original = getDemoLedger();
const month = "2026-11-01";
const row: Expense = { ...original.expenses[0], id: "qa-cross-page", amount: 125.5, expenseDate: "2026-11-08", status: "confirmed", category: "อาหาร", analysis: undefined };
const budget = { id: "qa-budget", userId: row.userId, category: "อาหาร", monthStart: month, amount: 200 };
afterEach(() => {
  setDemoExpenses(original.expenses);
  setDemoIncomes(original.incomes);
  setDemoMonthBudgets(month, original.budgets.filter(row => row.monthStart === month));
});

function snapshot() {
  const ledger = getDemoLedger();
  return { summary: summarizeMonth(ledger.expenses, ledger.incomes, month), budgets: demoBudgetSummaries(month), rows: ledger.expenses.filter(row => row.expenseDate.startsWith("2026-11")) };
}

describe("cross-page finance consistency", () => {
  it("shares added and edited expenses with reports, daily chart and budget totals", () => {
    setDemoMonthBudgets(month, [budget]);
    setDemoExpenses([row]);
    let data = snapshot();
    expect(data.summary.monthlyExpense).toBe(125.5);
    expect(data.budgets[0].spentAmount).toBe(125.5);
    expect(expenseListTotal(data.rows, "all").total).toBe(125.5);
    setDemoExpenses(rows => rows.map(row => ({ ...row, amount: 175.25 })));
    data = snapshot();
    expect(data.summary.monthlyExpense).toBe(175.25);
    expect(data.budgets[0].spentAmount).toBe(175.25);
    expect(data.budgets[0].remainingAmount).toBe(24.75);
    expect(dailyExpenseSeries(data.rows, new Date("2026-11-08T12:00:00+07:00")).reduce((sum, point) => sum + point.amount, 0)).toBe(175.25);
  });
  it.each(["pending", "cancelled"] as const)("excludes %s consistently from report and budget, while retaining its ledger row", status => {
    setDemoMonthBudgets(month, [budget]);
    setDemoExpenses([{ ...row, status }]);
    const data = snapshot();
    expect(data.summary.monthlyExpense).toBe(0);
    expect(data.budgets[0].spentAmount).toBe(0);
    expect(expenseListTotal(data.rows, "all").total).toBe(0);
    expect(expenseListTotal(data.rows, status).total).toBe(125.5);
    expect(data.rows).toHaveLength(1);
  });
  it("moves category usage when editing category and removes usage when moving to another month", () => {
    setDemoMonthBudgets(month, [budget, { ...budget, id: "travel", category: "เดินทาง" }]);
    setDemoExpenses([{ ...row, category: "เดินทาง" }]);
    expect(snapshot().budgets.map(row => row.spentAmount)).toEqual([0, 125.5]);
    setDemoExpenses([{ ...row, expenseDate: "2026-10-08" }]);
    expect(snapshot().summary.monthlyExpense).toBe(0);
    expect(snapshot().budgets.map(row => row.spentAmount)).toEqual([0, 0]);
  });
  it("retains edited budgets across navigation and month changes without changing the seed", () => {
    setDemoMonthBudgets(month, [budget]);
    setDemoMonthBudgets(month, rows => rows.map(row => ({ ...row, amount: 300 })));
    expect(demoBudgetSummaries(month)[0].budgetAmount).toBe(300);
    expect(getDemoLedger().budgets.filter(row => row.monthStart !== month)).toEqual(original.budgets.filter(row => row.monthStart !== month));
    expect(original.budgets.some(row => row.id === budget.id)).toBe(false);
    expect(computeBudgetSummaries(getDemoLedger().budgets.filter(row => row.monthStart === month), getDemoLedger().expenses, month, getDemoLedger().incomes, DEMO_INCOME_DAY)).toEqual(demoBudgetSummaries(month));
  });
});
