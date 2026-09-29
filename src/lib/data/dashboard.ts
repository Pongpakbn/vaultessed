// Dashboard data layer — the ONLY module the dashboard page asks for
// data. Every metric below is computed from the authenticated user's
// own rows (the per-table data layers + RLS scope everything), so no
// user_id ever comes from a form or request body.
//
// Month filtering: `monthStart` is a "YYYY-MM-01" value (mid-month
// values are normalized); rows match when their date's "YYYY-MM" key
// equals the selected month's.
//
// Status rules (spec): expense totals include ONLY status =
// "confirmed" — pending and cancelled never count.

import { getExpenses } from "@/lib/data/expenses";
import { getIncomes } from "@/lib/data/incomes";
import {
  getRecurringBills,
  getUpcomingBills as fetchUpcomingBills,
} from "@/lib/data/recurring-bills";
import {
  getBudgetSummaries,
} from "@/lib/data/budgets";
import { getFinancialSettings } from "@/lib/data/financial-settings";
import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";
import { totalIncomes } from "@/lib/finance-calc";
import type { BudgetSummary, FinancialSettings, SafeToSpendResult } from "@/types/finance";
import type { UpcomingBill } from "@/lib/finance-calc";
import type { Expense, Income } from "@/types/finance";

/** Confirmed-expense total per category, highest first. */
export type CategoryExpenseSummary = { category: string; total: number };

/** Everything the dashboard renders, from a single per-table fetch. */
export type DashboardData = {
  monthStart: string;
  /** Metric 1 — sum of the month's incomes. */
  monthlyIncome: number;
  /** Metric 2 — sum of the month's CONFIRMED expenses. */
  monthlyExpense: number;
  /** Metric 3 — monthlyIncome − monthlyExpense ("คงเหลือจากรายการ
   *  ที่บันทึก" — explicitly NOT a real bank balance). */
  monthlyBalance: number;
  /** Metric 4 — confirmed expenses grouped by category, desc. */
  categoryExpense: CategoryExpenseSummary[];
  /** Metric 5 — newest expenses first, capped. */
  recentExpenses: Expense[];
  /** Metric 6 — pending expenses awaiting review. */
  pendingExpenses: Expense[];
  /** Metric 7 — active bills by next due date (due_day 28–31 safe). */
  upcomingBills: UpcomingBill[];
  /** Metric 8 — budgets vs confirmed spend per category. */
  budgetSummary: BudgetSummary[];
  /** Full own lists for the current-month chart series (daily trend,
   *  cash flow, monthly comparison). */
  expenses: Expense[];
  incomes: Income[];
  /** Safe-to-spend inputs, or null when not set up yet. */
  financialSettings: FinancialSettings | null;
  /** Safe-to-spend breakdown (computed here, never in a component),
   *  or null while not set up — the UI then shows the setup state. */
  safeToSpend: SafeToSpendResult | null;
};

/** Normalizes any "YYYY-MM-…" value to the month's first day. */
function normalizeMonthStart(monthStart: string): string {
  const monthKey = monthStart.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error("monthStart must look like YYYY-MM-01");
  }
  return `${monthKey}-01`;
}

function isSameMonth(isoDate: string, monthStart: string): boolean {
  return isoDate.slice(0, 7) === monthStart.slice(0, 7);
}

function sortByNewest(expenses: Expense[]): Expense[] {
  return [...expenses].sort(
    (a, b) =>
      b.expenseDate.localeCompare(a.expenseDate) ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

// ---------- Single-metric helpers (spec function list) ----------

/** Metric 1 — the month's income total for the signed-in user. */
export async function getMonthlyIncomeTotal(
  monthStart: string
): Promise<number> {
  const month = normalizeMonthStart(monthStart);
  const incomes = await getIncomes();
  return totalIncomes(incomes.filter((i) => isSameMonth(i.incomeDate, month)));
}

/** Metric 2 — the month's CONFIRMED expense total. */
export async function getMonthlyExpenseTotal(
  monthStart: string
): Promise<number> {
  const month = normalizeMonthStart(monthStart);
  const expenses = await getExpenses();
  return expenses
    .filter(
      (e) => e.status === "confirmed" && isSameMonth(e.expenseDate, month)
    )
    .reduce((sum, e) => sum + e.amount, 0);
}

/** Metric 3 — monthlyIncome − monthlyExpense (preliminary formula). */
export async function getMonthlyBalance(
  monthStart: string
): Promise<number> {
  const month = normalizeMonthStart(monthStart);
  const [income, expense] = await Promise.all([
    getMonthlyIncomeTotal(month),
    getMonthlyExpenseTotal(month),
  ]);
  return income - expense;
}

/** Metric 5 — newest expenses first, capped at `limit`. */
export async function getRecentExpenses(limit = 5): Promise<Expense[]> {
  const expenses = await getExpenses();
  return sortByNewest(expenses).slice(0, limit);
}

/** Metric 6 — pending expenses awaiting review, newest first. */
export async function getPendingExpenses(): Promise<Expense[]> {
  const expenses = await getExpenses();
  return sortByNewest(expenses.filter((e) => e.status === "pending"));
}

/** Metric 7 — active bills by next due date (handles due_day 28–31). */
export async function getUpcomingBills(limit = 4): Promise<UpcomingBill[]> {
  return fetchUpcomingBills(new Date(), limit);
}

/** Metric 4 — confirmed expenses of the month grouped by category. */
export async function getCategoryExpenseSummary(
  monthStart: string
): Promise<CategoryExpenseSummary[]> {
  const month = normalizeMonthStart(monthStart);
  const expenses = await getExpenses();
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    if (
      expense.status === "confirmed" &&
      isSameMonth(expense.expenseDate, month)
    ) {
      totals.set(
        expense.category,
        (totals.get(expense.category) ?? 0) + expense.amount
      );
    }
  }
  return [...totals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}

/** Metric 8 — budget vs confirmed spend per category for the month. */
export async function getBudgetSummary(
  monthStart: string
): Promise<BudgetSummary[]> {
  return getBudgetSummaries(normalizeMonthStart(monthStart));
}

// ---------- One-shot loader ----------

/**
 * Loads every dashboard metric for the selected month with ONE fetch
 * per table (expenses, incomes, bills, budgets) instead of one per
 * metric. Everything is scoped to the signed-in user by RLS.
 */
export async function getDashboardData(
  monthStart: string
): Promise<DashboardData> {
  const month = normalizeMonthStart(monthStart);

  const [expenses, incomes, upcomingBills, budgetSummary, financialSettings, bills] =
    await Promise.all([
      getExpenses(),
      getIncomes(),
      fetchUpcomingBills(new Date(), 4),
      getBudgetSummaries(month),
      getFinancialSettings(),
      getRecurringBills(),
    ]);

  const monthIncomes = incomes.filter((i) => isSameMonth(i.incomeDate, month));
  const confirmedMonthExpenses = expenses.filter(
    (e) => e.status === "confirmed" && isSameMonth(e.expenseDate, month)
  );

  const monthlyIncome = totalIncomes(monthIncomes);
  const monthlyExpense = confirmedMonthExpenses.reduce(
    (sum, e) => sum + e.amount,
    0
  );

  const totals = new Map<string, number>();
  for (const expense of confirmedMonthExpenses) {
    totals.set(
      expense.category,
      (totals.get(expense.category) ?? 0) + expense.amount
    );
  }
  const categoryExpense: CategoryExpenseSummary[] = [...totals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);

  const newest = sortByNewest(expenses);

  return {
    monthStart: month,
    monthlyIncome,
    monthlyExpense,
    monthlyBalance: monthlyIncome - monthlyExpense,
    categoryExpense,
    recentExpenses: newest.slice(0, 5),
    pendingExpenses: newest.filter((e) => e.status === "pending"),
    upcomingBills,
    budgetSummary,
    expenses,
    incomes,
    financialSettings,
    safeToSpend: financialSettings
      ? calculateSafeToSpend({
          currentBalance: financialSettings.currentBalance,
          safetyBuffer: financialSettings.safetyBuffer,
          nextIncomeDate: financialSettings.nextIncomeDate,
          nextIncomeAmount: financialSettings.nextIncomeAmount,
          bills, // active/inactive + dueDay from the real recurring bills
          now: new Date(),
        })
      : null,
  };
}
