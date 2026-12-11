// Dashboard data layer — the ONLY module the dashboard page asks for
// data. The one-shot loader (getDashboardData) delegates the shared
// month metrics to dashboard-core.loadFinanceSnapshot and adds the budget
// summaries computed from the snapshot's own rows (no second expenses
// fetch). Single-metric helpers were removed: every one of them
// re-fetched a full table; the page only ever used this loader.
//
// Month filtering: `monthStart` is a "YYYY-MM-01" value (mid-month
// values are normalized); rows match when their date's "YYYY-MM" key
// equals the selected month's.
//
// Status rules (spec): expense totals include ONLY status =
// "confirmed" — pending and cancelled never count.

import {
  computeBudgetSummaries,
  getBudgets,
} from "@/lib/data/budgets";
import {
  loadFinanceSnapshot,
  type CategoryExpenseSummary as CoreCategoryExpenseSummary,
  type MonthFlow,
} from "@/lib/data/dashboard-core";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/env";
import type { UpcomingBill } from "@/lib/finance-calc";
import type { UnpaidInstallment } from "@/lib/installments";
import { ExpensesError } from "@/lib/data/expenses";
import type { AccountsTotal } from "@/lib/account-activity";
import type {
  AccountTransfer,
  BudgetSummary,
  Expense,
  FinancialAccount,
  FinancialSettings,
  Income,
  RecurringBill,
  SafeToSpendResult,
} from "@/types/finance";

export type { CategoryExpenseSummary } from "@/lib/data/dashboard-core";

/** Everything the dashboard renders, from a single per-table fetch. */
export type DashboardData = {
  installmentDues?: UnpaidInstallment[];
  monthlyGrossExpense?: number;
  monthlyRefund?: number;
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
  /** Same totals for the previous month (month-over-month by category). */
  previousCategoryExpense?: CoreCategoryExpenseSummary[];
  /** Entry counts and the change against the previous month. */
  incomeFlow: MonthFlow;
  expenseFlow: MonthFlow;
  /** Metric 6 — pending expenses awaiting review. */
  pendingExpenses: Expense[];
  /** Metric 7 — active bills by next due date (due_day 28–31 safe). */
  upcomingBills: UpcomingBill[];
  /** All own bills, for the 14-day obligations total (includes arrears). */
  bills?: RecurringBill[];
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
  /** Accounts, transfers and the account total when the balance source is accounts (empty / null otherwise). */
  accounts?: FinancialAccount[];
  transfers?: AccountTransfer[];
  accountsTotal?: AccountsTotal | null;
};

/** Normalizes any "YYYY-MM-…" value to the month's first day. */
function normalizeMonthStart(monthStart: string): string {
  const monthKey = monthStart.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error("monthStart must look like YYYY-MM-01");
  }
  return `${monthKey}-01`;
}

// ---------- One-shot loader ----------

/**
 * Loads every dashboard metric for the selected month with ONE fetch
 * per table (expenses, incomes, bills, budgets) instead of one per
 * metric. Everything is scoped to the signed-in user by RLS, and the
 * month metrics come from the shared dashboard-core. Budget summaries are computed from
 * the snapshot's own expense rows, so the expenses table is read
 * exactly once per dashboard load.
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

  const [snapshot, budgets] = await Promise.all([
    loadFinanceSnapshot(client, null, month, new Date()),
    getBudgets(month),
  ]);

  return {
    monthStart: month,
    monthlyIncome: snapshot.monthlyIncome,
    monthlyExpense: snapshot.monthlyExpense,
    monthlyGrossExpense: snapshot.monthlyGrossExpense,
    monthlyRefund: snapshot.monthlyRefund,
    monthlyBalance: snapshot.monthlyBalance,
    categoryExpense: snapshot.categoryExpense,
    previousCategoryExpense: snapshot.previousCategoryExpense,
    incomeFlow: snapshot.incomeFlow,
    expenseFlow: snapshot.expenseFlow,
    pendingExpenses: snapshot.pendingExpenses,
    installmentDues: snapshot.installmentDues,
    upcomingBills: snapshot.upcomingBills,
    bills: snapshot.bills,
    budgetSummary: computeBudgetSummaries(budgets, snapshot.expenses, month, snapshot.incomes),
    expenses: snapshot.expenses,
    incomes: snapshot.incomes,
    financialSettings: snapshot.financialSettings,
    safeToSpend: snapshot.safeToSpend,
    accounts: snapshot.accounts,
    transfers: snapshot.transfers,
    accountsTotal: snapshot.accountsTotal,
  };
}
