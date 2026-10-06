// Shared finance snapshot core — the SINGLE implementation of the
// dashboard's month metrics, consumed by BOTH:
//   • the web dashboard (dashboard.ts passes the signed-in user's
//     browser client — RLS scopes every row, userId stays null)
//   • the LINE adapter (src/services/line-finance-adapter.ts passes
//     the server-side service-role client plus the user id resolved
//     exclusively from the profiles.line_user_id account link)
//
// Status rules are the dashboard's own: expense totals include ONLY
// status = "confirmed" — pending and cancelled never count.
//
// Aggregation reuses the pure helpers in finance-calc and
// calculateSafeToSpend, so a LINE summary and the dashboard page can
// never drift apart. Row mapping reuses expenses-core/incomes-core.

import type { SupabaseClient } from "@supabase/supabase-js";

import { mapRow as mapExpenseRow, type ExpenseRow } from "./expenses-core";
import { mapRow as mapIncomeRow, type IncomeRow } from "./incomes-core";
import {
  categoryTotals,
  totalExpenses,
  totalIncomes,
  upcomingBills,
  type UpcomingBill,
} from "../finance-calc";
import { calculateSafeToSpend } from "../finance/safe-to-spend";
import type {
  Expense,
  FinancialSettings,
  Income,
  RecurringBill,
  SafeToSpendResult,
} from "../../types/finance";

// ---------- Row mapping (bills + settings live only here) ----------

type RecurringBillRow = {
  id: string;
  user_id: string;
  name: string;
  amount: number | string;
  due_day: number;
  category: string;
  is_active: boolean;
  last_paid_due_date?: string | null;
  created_at: string;
  updated_at: string;
};

type FinancialSettingsRow = {
  id: string;
  user_id: string;
  current_balance: number | string;
  /** Missing on rows read before migration 017 — updated_at stands in. */
  balance_as_of?: string | null;
  safety_buffer: number | string;
  next_income_date: string | null;
  next_income_amount: number | string | null;
  created_at: string;
  updated_at: string;
};

// ---------- Snapshot ----------

/** Confirmed-expense total per category of the month, highest first. */
export type CategoryExpenseSummary = { category: string; total: number };

/** Everything the dashboard page AND the LINE summary need, from one
 *  fetch per table. */
export type FinanceSnapshot = {
  monthStart: string;
  /** Sum of the month's incomes. */
  monthlyIncome: number;
  /** Sum of the month's CONFIRMED expenses. */
  monthlyExpense: number;
  /** monthlyIncome − monthlyExpense (recorded balance, not a bank). */
  monthlyBalance: number;
  /** Confirmed expenses of the month grouped by category, desc. */
  categoryExpense: CategoryExpenseSummary[];
  /** Pending expenses awaiting review, newest first. */
  pendingExpenses: Expense[];
  /** Active bills by next due date (due_day 28–31 safe). */
  upcomingBills: UpcomingBill[];
  /** Safe-to-spend inputs, or null when not set up. */
  financialSettings: FinancialSettings | null;
  /** Safe-to-spend breakdown, or null while not set up. */
  safeToSpend: SafeToSpendResult | null;
  /** Raw own lists (charts, reminders, derivations). */
  expenses: Expense[];
  incomes: Income[];
  bills: RecurringBill[];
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

/** Shared table fetch: userId null → RLS-scoped (browser client);
 *  userId set → explicit ownership filter (service-role client). */
async function selectAll<T>(
  supabase: SupabaseClient,
  table: string,
  userId: string | null
): Promise<T[]> {
  let query = supabase.from(table).select("*");
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query.order("created_at", {
    ascending: true,
  });
  if (error) throw new Error(`${table} lookup failed: ${error.message}`);
  return (data ?? []) as T[];
}

/**
 * Loads the finance snapshot for one month. `now` is injected so the
 * LINE summary, the dashboard and tests share one clock.
 */
export async function loadFinanceSnapshot(
  supabase: SupabaseClient,
  userId: string | null,
  monthStart: string,
  now: Date
): Promise<FinanceSnapshot> {
  const month = normalizeMonthStart(monthStart);

  const [expenseRows, incomeRows, billRows, settingsResult] =
    await Promise.all([
      selectAll<ExpenseRow>(supabase, "expenses", userId),
      selectAll<IncomeRow>(supabase, "incomes", userId),
      selectAll<RecurringBillRow>(supabase, "recurring_bills", userId),
      (async () => {
        let query = supabase.from("financial_settings").select("*");
        if (userId) query = query.eq("user_id", userId);
        const { data, error } = await query.maybeSingle();
        if (error) {
          throw new Error(`financial_settings lookup failed: ${error.message}`);
        }
        return data as FinancialSettingsRow | null;
      })(),
    ]);

  const expenses = expenseRows.map(mapExpenseRow);
  const incomes = incomeRows.map(mapIncomeRow);
  const bills: RecurringBill[] = billRows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    name: row.name,
    amount: Number(row.amount),
    dueDay: row.due_day,
    category: row.category,
    isActive: row.is_active,
    lastPaidDueDate: row.last_paid_due_date ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const financialSettings: FinancialSettings | null = settingsResult
    ? {
        id: settingsResult.id,
        userId: settingsResult.user_id,
        currentBalance: Number(settingsResult.current_balance),
        balanceAsOf: settingsResult.balance_as_of ?? settingsResult.updated_at,
        safetyBuffer: Number(settingsResult.safety_buffer),
        nextIncomeDate: settingsResult.next_income_date,
        nextIncomeAmount:
          settingsResult.next_income_amount == null
            ? null
            : Number(settingsResult.next_income_amount),
        createdAt: settingsResult.created_at,
        updatedAt: settingsResult.updated_at,
      }
    : null;

  const monthIncomes = incomes.filter((i) =>
    isSameMonth(i.incomeDate, month)
  );
  const confirmedMonthExpenses = expenses.filter(
    (e) => e.status === "confirmed" && isSameMonth(e.expenseDate, month)
  );

  const pendingExpenses = [...expenses]
    .filter((e) => e.status === "pending")
    .sort(
      (a, b) =>
        b.expenseDate.localeCompare(a.expenseDate) ||
        b.createdAt.localeCompare(a.createdAt)
    );

  const monthlyIncome = totalIncomes(monthIncomes);
  const monthlyExpense = totalExpenses(confirmedMonthExpenses);

  return {
    monthStart: month,
    monthlyIncome,
    monthlyExpense,
    monthlyBalance: monthlyIncome - monthlyExpense,
    categoryExpense: categoryTotals(confirmedMonthExpenses),
    pendingExpenses,
    upcomingBills: upcomingBills(bills, now, 4),
    financialSettings,
    safeToSpend: financialSettings
      ? calculateSafeToSpend({
          currentBalance: financialSettings.currentBalance,
          balanceAsOf: financialSettings.balanceAsOf,
          safetyBuffer: financialSettings.safetyBuffer,
          nextIncomeDate: financialSettings.nextIncomeDate,
          nextIncomeAmount: financialSettings.nextIncomeAmount,
          bills,
          expenses,
          incomes,
          now,
        })
      : null,
    expenses,
    incomes,
    bills,
  };
}
