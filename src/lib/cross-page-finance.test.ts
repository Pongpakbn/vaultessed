import { afterEach, describe, expect, it } from "vitest";
import { getDemoLedger, setDemoExpenses, setDemoIncomes, setDemoMonthBudgets } from "./demo-ledger";
import { DEMO_INCOME_DAY, demoBudgetSummaries } from "./demo-finance";
import { summarizeMonth } from "./data/dashboard-core";
import { computeBudgetSummaries } from "./data/budgets";
import { expenseListTotal, dailyExpenseSeries, monthlySeries } from "./finance-calc";
import { buildCycleCalendar } from "./calendar";
import { getPaydayCycleRange, isIncomeInCycle } from "./payday-cycle";
import type { Expense, Income } from "@/types/finance";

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

describe("salary paid a day before payday", () => {
  const INCOME_DAY = 25;
  const income = (id: string, incomeType: string, amount: number, incomeDate: string, analysis?: Income["analysis"]): Income =>
    ({ id, userId: row.userId, amount, incomeDate, incomeType, source: "web", note: null, createdAt: `${incomeDate}T03:00:00.000Z`, analysis });
  const refund: Income["analysis"] = { category: null, kind: "refund", accountId: null, accountName: null, transferId: null, refundExpenseId: "e", refundCategory: "อาหาร", balanceTreatment: "auto", balanceAnchor: null };
  const incomes = [
    income("other", "อื่น ๆ", 300, "2026-12-22"),
    income("refund", "อื่น ๆ", 800, "2026-12-22", refund),
    income("salary", "เงินเดือน", 45000, "2026-12-24"),
  ];

  // The income list and the CSV also hold refunds, so theirs are compared row by row.
  it.each([
    ["the cycle that closes on 24 Dec", "2026-12-01", 300, ["other", "refund"]],
    ["the cycle that starts on 25 Dec", "2027-01-01", 45000, ["salary"]],
  ])("counts the same income on every page for %s", (_, monthStart, total, listed) => {
    const range = getPaydayCycleRange(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), INCOME_DAY);
    expect(summarizeMonth([], incomes, monthStart, INCOME_DAY).monthlyIncome).toBe(total);
    expect(buildCycleCalendar(range, [], incomes, [], [], "2026-12-24", "all", [], INCOME_DAY).totalIncome).toBe(total);
    expect(monthlySeries(incomes, [], INCOME_DAY).find(point => point.monthKey === monthStart.slice(0, 7))?.income).toBe(total);
    expect(incomes.filter(i => isIncomeInCycle(i, range, INCOME_DAY)).map(i => i.id)).toEqual(listed);
  });
});
