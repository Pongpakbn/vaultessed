// Dashboard data layer — the ONLY module the dashboard page asks for
// data. The one-shot loader (getDashboardData) delegates the shared
// month metrics to dashboard-core.loadFinanceSnapshot — the exact same
// implementation the LINE summary uses — and adds the budget
// summaries the page renders. Single-metric helpers below stay on the
// per-table data layers (browser client, RLS-scoped).
//
// Month filtering: `monthStart` is a "YYYY-MM-01" value (mid-month
// values are normalized); rows match when their date's "YYYY-MM" key
// equals the selected month's.
//
// Status rules (spec): expense totals include ONLY status =
// "confirmed" — pending and cancelled never count.

import { getExpenses, ExpensesError } from "@/lib/data/expenses";
import { getIncomes } from "@/lib/data/incomes";
import { getUpcomingBills as fetchUpcomingBills } from "@/lib/data/recurring-bills";
import { getBudgetSummaries } from "@/lib/data/budgets";
import { totalIncomes, type UpcomingBill } from "@/lib/finance-calc";
import {
  loadFinanceSnapshot,
  type CategoryExpenseSummary as CoreCategoryExpenseSummary,
} from "@/lib/data/dashboard-core";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/env";
import type {
  BudgetSummary,
  Expense,
  FinancialSettings,
  Income,
  SafeToSpendResult,
} from "@/types/finance";

export type { CategoryExpenseSummary } from "@/lib/data/dashboard-core";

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
  categoryExpense: CoreCategoryExpenseSummary[];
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
): Promise<CoreCategoryExpenseSummary[]> {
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
 * metric. Everything is scoped to the signed-in user by RLS, and the
 * month metrics come from the shared dashboard-core — the same code
 * the LINE monthly summary runs.
 */
export async function getDashboardData(
  monthStart: string
): Promise<DashboardData> {
  const month = normalizeMonthStart(monthStart);

  // Mirrors the per-table layers: no Supabase credentials → typed
  // not_configured error, never a fake snapshot.
  const client = getSupabaseBrowserClient();
  if (!client) {
    throw new ExpensesError("not_configured", SUPABASE_NOT_CONFIGURED_MESSAGE);
  }

  const [snapshot, budgetSummary] = await Promise.all([
    loadFinanceSnapshot(client, null, month, new Date()),
    getBudgetSummaries(month),
  ]);

  return {
    monthStart: month,
    monthlyIncome: snapshot.monthlyIncome,
    monthlyExpense: snapshot.monthlyExpense,
    monthlyBalance: snapshot.monthlyBalance,
    categoryExpense: snapshot.categoryExpense,
    recentExpenses: sortByNewest(snapshot.expenses).slice(0, 5),
    pendingExpenses: snapshot.pendingExpenses,
    upcomingBills: snapshot.upcomingBills,
    budgetSummary,
    expenses: snapshot.expenses,
    incomes: snapshot.incomes,
    financialSettings: snapshot.financialSettings,
    safeToSpend: snapshot.safeToSpend,
  };
}
