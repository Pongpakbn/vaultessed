// Shared finance snapshot core — the SINGLE implementation of the
// dashboard's month metrics. The web dashboard (dashboard.ts) passes the
// signed-in user's browser client — RLS scopes every row, userId stays
// null. A server-side caller would pass a service-role client plus the
// user id it resolved.
//
// Status rules are the dashboard's own: expense totals include ONLY
// status = "confirmed" — pending and cancelled never count.
//
// Aggregation reuses the pure helpers in finance-calc and
// calculateSafeToSpend, so the dashboard and those helpers can never
// drift apart. Row mapping reuses expenses-core/incomes-core.

import type { SupabaseClient } from "@supabase/supabase-js";
import { loadInstallmentState } from "./installments-core";
import { unpaidInstallments, type UnpaidInstallment } from "../installments";
import { readAllRows } from "./read-all";
import { attachTransactionAnalysis, mapAccountRow, mapTransferRow, type AccountRow, type TransferRow } from "./transaction-analysis";
import { accountsTotal, type AccountsTotal } from "../account-activity";
import { isInternalTransfer, isRefund } from "../transaction-analysis";

import { mapRow as mapExpenseRow, type ExpenseRow } from "./expenses-core";
import { mapRow as mapIncomeRow, type IncomeRow } from "./incomes-core";
import {
  categoryTotals,
  recentMonthOptions,
  toBangkokISODate,
  totalExpenses,
  totalIncomes,
  upcomingBills,
  type UpcomingBill,
} from "../finance-calc";
import { calculateSafeToSpend } from "../finance/safe-to-spend";
import type {
  AccountTransfer,
  Expense,
  FinancialAccount,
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
  /** Missing on rows read before migration 024 — monthly. */
  frequency?: RecurringBill["frequency"] | null;
  due_day: number;
  due_month?: number | null;
  category: string;
  is_active: boolean;
  last_paid_due_date?: string | null;
  /** Missing before migration 047. */
  account_id?: string | null;
  card_account_id?: string | null;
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
  /** Missing on rows read before migration 021 — counts as 0. */
  planned_savings?: number | string | null;
  /** Missing on rows read before migration 023 — no monthly payday. */
  income_day?: number | null;
  next_income_date: string | null;
  next_income_amount: number | string | null;
  /** Missing on rows read before migration 045: manual. */
  balance_source?: "manual" | "accounts" | null;
  created_at: string;
  updated_at: string;
};

// ---------- Snapshot ----------

/** Confirmed-expense total per category of the month, highest first. */
export type CategoryExpenseSummary = { category: string; total: number };

/** How many entries make up a month's total, and how that total moved
 *  against the month before. */
export type MonthFlow = {
  entryCount: number;
  previousTotal: number;
  /** (total − previousTotal) / previousTotal; null when the previous
   *  month had nothing to compare against. */
  changeRatio: number | null;
};

/** The selected month's totals, all derived from the same rows. */
export type MonthSummary = {
  monthlyGrossExpense?: number;
  monthlyRefund?: number;
  /** Sum of the month's incomes. */
  monthlyIncome: number;
  /** Sum of the month's CONFIRMED expenses. */
  monthlyExpense: number;
  /** monthlyIncome − monthlyExpense (recorded balance, not a bank). */
  monthlyBalance: number;
  /** Confirmed expenses of the month grouped by category, desc. */
  categoryExpense: CategoryExpenseSummary[];
  /** The previous month's categoryExpense, same rules, for the month-over-month comparison. */
  previousCategoryExpense?: CategoryExpenseSummary[];
  incomeFlow: MonthFlow;
  /** Counts confirmed expenses only, like monthlyExpense. */
  expenseFlow: MonthFlow;
};

/** Everything the dashboard page needs, from one
 *  fetch per table. */
export type FinanceSnapshot = MonthSummary & {
  installmentDues?: UnpaidInstallment[];
  monthStart: string;
  /** Pending expenses awaiting review, newest first. */
  pendingExpenses: Expense[];
  /** Active bills by next due date (due_day 28–31 safe). */
  upcomingBills: UpcomingBill[];
  /** Safe-to-spend inputs, or null when not set up. */
  financialSettings: FinancialSettings | null;
  /** Safe-to-spend breakdown, or null while not set up. */
  safeToSpend: SafeToSpendResult | null;
  /** Own accounts and transfers (empty when they could not be read and the balance does not depend on them). */
  accounts: FinancialAccount[];
  transfers: AccountTransfer[];
  /** The account total behind Safe-to-Spend when the balance source is accounts; null otherwise. */
  accountsTotal: AccountsTotal | null;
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

/** "2026-01-01" → "2025-12-01". */
function previousMonthStart(monthStart: string): string {
  const year = Number(monthStart.slice(0, 4));
  const month = Number(monthStart.slice(5, 7));
  return month === 1
    ? `${year - 1}-12-01`
    : `${year}-${String(month - 1).padStart(2, "0")}-01`;
}

function monthFlow(total: number, entryCount: number, previousTotal: number): MonthFlow {
  return {
    entryCount,
    previousTotal,
    changeRatio: previousTotal === 0 ? null : (total - previousTotal) / previousTotal,
  };
}

/**
 * The month metrics shown on the dashboard, from rows that must cover
 * `monthStart` and the month before it. Expense figures count
 * confirmed rows only.
 */
export function summarizeMonth(
  expenses: Expense[],
  incomes: Income[],
  monthStart: string
): MonthSummary {
  const month = normalizeMonthStart(monthStart);
  const previous = previousMonthStart(month);
  const confirmed = expenses.filter((e) => e.status === "confirmed" && !isInternalTransfer(e));
  const monthExpenses = confirmed.filter((e) => isSameMonth(e.expenseDate, month));
  const monthIncomes = incomes.filter((i) => isSameMonth(i.incomeDate, month));
  const monthlyIncome = totalIncomes(monthIncomes);
  const monthlyGrossExpense = totalExpenses(monthExpenses);
  const monthlyRefund = monthIncomes.filter(isRefund).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;
  const monthlyExpense = (Math.round(monthlyGrossExpense * 100) - Math.round(monthlyRefund * 100)) / 100;
  const previousRefund = incomes.filter(i => isSameMonth(i.incomeDate, previous) && isRefund(i)).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;

  return {
    monthlyIncome,
    monthlyExpense,
    monthlyGrossExpense,
    monthlyRefund,
    monthlyBalance: monthlyIncome - monthlyExpense,
    categoryExpense: categoryTotals(monthExpenses, monthIncomes.filter(isRefund)),
    previousCategoryExpense: categoryTotals(
      confirmed.filter((e) => isSameMonth(e.expenseDate, previous)),
      incomes.filter((i) => isSameMonth(i.incomeDate, previous) && isRefund(i))
    ),
    incomeFlow: monthFlow(
      monthlyIncome,
      monthIncomes.filter(i => !isInternalTransfer(i) && !isRefund(i)).length,
      totalIncomes(incomes.filter((i) => isSameMonth(i.incomeDate, previous)))
    ),
    expenseFlow: monthFlow(
      monthlyExpense,
      monthExpenses.length,
      totalExpenses(confirmed.filter((e) => isSameMonth(e.expenseDate, previous))) - previousRefund
    ),
  };
}

/** Months of transactions the snapshot reads (current month included). */
export const SNAPSHOT_HISTORY_MONTHS = 12;

/**
 * First date the snapshot must read: the history window, the selected
 * month, or the day the balance was stated, whichever is earliest.
 * Live balance adds up everything recorded after that statement.
 */
function historyStart(
  month: string,
  now: Date,
  settings: FinancialSettingsRow | null,
  /** Oldest account opening balance date, when the balance comes from accounts. */
  oldestOpening: string | null = null
): string {
  const windowStart = recentMonthOptions(now, {
    back: SNAPSHOT_HISTORY_MONTHS - 1,
    ahead: 0,
  }).at(-1)!;
  const balanceAsOf = settings
    ? settings.balance_as_of ?? settings.updated_at
    : null;
  const statedDay = balanceAsOf
    ? toBangkokISODate(new Date(Date.parse(balanceAsOf)))
    : windowStart;
  return [windowStart, previousMonthStart(month), statedDay, ...(oldestOpening ? [oldestOpening] : [])].sort()[0];
}

type TableQuery = ReturnType<ReturnType<SupabaseClient["from"]>["select"]>;

/** Shared table fetch: userId null → RLS-scoped (browser client);
 *  userId set → explicit ownership filter (service-role client).
 *  `narrow` adds the date window. */
async function selectAll<T>(
  supabase: SupabaseClient,
  table: string,
  userId: string | null,
  narrow: (query: TableQuery) => TableQuery = (query) => query
): Promise<T[]> {
  return readAllRows<T>((from, to) => {
    let query = supabase.from(table).select("*");
    if (userId) query = query.eq("user_id", userId);
    return narrow(query).order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to);
  });
}

/**
 * Loads the finance snapshot for one month. `now` is injected so the
 * dashboard and tests share one clock.
 */
async function loadAccountsAndTransfers(supabase: SupabaseClient, userId: string | null): Promise<{ accounts: FinancialAccount[]; transfers: AccountTransfer[] }> {
  const [accountRows, transferRows] = await Promise.all([
    selectAll<AccountRow>(supabase, "financial_accounts", userId),
    selectAll<TransferRow>(supabase, "account_transfers", userId),
  ]);
  return { accounts: accountRows.map(mapAccountRow), transfers: transferRows.map(mapTransferRow) };
}

export async function loadFinanceSnapshot(
  supabase: SupabaseClient,
  userId: string | null,
  monthStart: string,
  now: Date
): Promise<FinanceSnapshot> {
  const month = normalizeMonthStart(monthStart);

  // Settings first: the stated-balance day decides how far back to read.
  let settingsQuery = supabase.from("financial_settings").select("*");
  if (userId) settingsQuery = settingsQuery.eq("user_id", userId);
  const { data: settingsData, error: settingsError } =
    await settingsQuery.maybeSingle();
  if (settingsError) {
    throw new Error(`financial_settings lookup failed: ${settingsError.message}`);
  }
  const settingsResult = settingsData as FinancialSettingsRow | null;
  // The account total needs every entry since the oldest opening balance, however long ago it was set.
  const usesAccounts = settingsResult?.balance_source === "accounts";
  // The home page tabs and the transfer count need the accounts whatever the balance source is, but a failed
  // read only matters when the balance depends on it.
  const { accounts, transfers } = await loadAccountsAndTransfers(supabase, userId).catch(error => {
    if (usesAccounts) throw error;
    return { accounts: [] as FinancialAccount[], transfers: [] as AccountTransfer[] };
  });
  const openings = accounts.filter(a => !a.archivedAt && a.openingBalanceDate).map(a => a.openingBalanceDate!).sort();
  const from = historyStart(month, now, settingsResult, openings[0] ?? null);

  const [expenseRows, incomeRows, billRows, installmentState] = await Promise.all([
    // Pending rows stay visible whatever their date until reviewed.
    selectAll<ExpenseRow>(supabase, "expenses", userId, (q) =>
      q.or(`expense_date.gte.${from},status.eq.pending`)
    ),
    selectAll<IncomeRow>(supabase, "incomes", userId, (q) =>
      q.gte("income_date", from)
    ),
    selectAll<RecurringBillRow>(supabase, "recurring_bills", userId),
    loadInstallmentState(supabase, userId),
  ]);

  const { expenses, incomes } = await attachTransactionAnalysis(supabase, userId, expenseRows.map(mapExpenseRow), incomeRows.map(mapIncomeRow));
  const bills: RecurringBill[] = billRows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    name: row.name,
    amount: Number(row.amount),
    frequency: row.frequency ?? "monthly",
    dueDay: row.due_day,
    dueMonth: row.due_month ?? null,
    category: row.category,
    isActive: row.is_active,
    lastPaidDueDate: row.last_paid_due_date ?? null,
    accountId: row.account_id ?? null,
    cardAccountId: row.card_account_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
  const installmentDues = unpaidInstallments(installmentState);

  const financialSettings: FinancialSettings | null = settingsResult
    ? {
        id: settingsResult.id,
        userId: settingsResult.user_id,
        currentBalance: Number(settingsResult.current_balance),
        balanceAsOf: settingsResult.balance_as_of ?? settingsResult.updated_at,
        safetyBuffer: Number(settingsResult.safety_buffer),
        plannedSavings: Number(settingsResult.planned_savings ?? 0),
        incomeDay: settingsResult.income_day ?? null,
        nextIncomeDate: settingsResult.next_income_date,
        nextIncomeAmount:
          settingsResult.next_income_amount == null
            ? null
            : Number(settingsResult.next_income_amount),
        balanceSource: settingsResult.balance_source === "accounts" ? "accounts" : "manual",
        createdAt: settingsResult.created_at,
        updatedAt: settingsResult.updated_at,
      }
    : null;

  const total: AccountsTotal | null = usesAccounts ? accountsTotal(accounts, expenses, incomes, transfers, toBangkokISODate(now)) : null;
  const pendingExpenses = [...expenses]
    .filter((e) => e.status === "pending")
    .sort(
      (a, b) =>
        b.expenseDate.localeCompare(a.expenseDate) ||
        b.createdAt.localeCompare(a.createdAt)
    );

  return {
    installmentDues,
    monthStart: month,
    ...summarizeMonth(expenses, incomes, month),
    pendingExpenses,
    upcomingBills: upcomingBills(bills, now, 4),
    financialSettings,
    accounts,
    transfers,
    accountsTotal: total,
    // With the accounts source a total that cannot be worked out gives no number at all: falling back to the
    // typed balance would quietly show a different amount than the user chose.
    safeToSpend: financialSettings && (!usesAccounts || total?.status === "ready")
      ? calculateSafeToSpend({
          ...(total?.status === "ready" ? { accountsBalance: { liveBalance: total.total, unplaced: total.ambiguous } } : {}),
          currentBalance: financialSettings.currentBalance,
          balanceAsOf: financialSettings.balanceAsOf,
          safetyBuffer: financialSettings.safetyBuffer,
          plannedSavings: financialSettings.plannedSavings,
          incomeDay: financialSettings.incomeDay,
          nextIncomeDate: financialSettings.nextIncomeDate,
          nextIncomeAmount: financialSettings.nextIncomeAmount,
          bills,
          installments: installmentDues,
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
