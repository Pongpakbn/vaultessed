// The finance snapshot: the dashboard's month metrics and Safe-to-Spend, worked out from the rows the API reads in one
// transaction (src/server/repositories/dashboard.repo.ts). Pure: the same function serves the browser and the tests.
//
// Status rules are the dashboard's own: expense totals include ONLY status = "confirmed" — pending and cancelled never count.
// Aggregation reuses the pure helpers in finance-calc and calculateSafeToSpend, so the dashboard and those helpers can
// never drift apart.

import { accountsTotal, type AccountsTotal } from "../../lib/account-activity";
import { cardStatementDays, creditCardIds } from "../../lib/account-kinds";
import {
  categoryTotals,
  recentMonthOptions,
  toBangkokISODate,
  totalExpenses,
  totalIncomes,
  upcomingBills,
  type UpcomingBill,
} from "../../lib/finance-calc";
import { calculateSafeToSpend } from "../../lib/finance/safe-to-spend";
import { effectiveCycleDateForIncome, getPaydayCycleRange, isDateInCycle, type PaydayCycleRange } from "../../lib/payday-cycle";
import { unpaidInstallments, type InstallmentState, type UnpaidInstallment } from "../../lib/installments";
import { isInternalTransfer, isRefund } from "../../lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, FinancialSettings, Income, RecurringBill, SafeToSpendResult } from "../../types/finance";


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
  /** The dates the totals cover: the payday cycle named after the month (the calendar month when no income day is set). */
  cycle?: PaydayCycleRange;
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
export function normalizeMonthStart(monthStart: string): string {
  const monthKey = monthStart.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error("monthStart must look like YYYY-MM-01");
  }
  return `${monthKey}-01`;
}

/** The payday cycle named after a "YYYY-MM-01" month. */
function cycleOfMonth(monthStart: string, incomeDay: number | null): PaydayCycleRange {
  return getPaydayCycleRange(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), incomeDay);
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
    changeRatio: previousTotal <= 0 ? null : (total - previousTotal) / previousTotal,
  };
}

/**
 * The month metrics shown on the dashboard, from rows that must cover
 * `monthStart` and the month before it. Expense figures count
 * confirmed rows only. With an `incomeDay` the month is the payday cycle
 * that closes in it (25 Nov - 24 Dec for December), otherwise the calendar month.
 */
export function summarizeMonth(
  expenses: Expense[],
  incomes: Income[],
  monthStart: string,
  incomeDay: number | null = null
): MonthSummary {
  const month = normalizeMonthStart(monthStart);
  const cycle = cycleOfMonth(month, incomeDay);
  const previousCycle = cycleOfMonth(previousMonthStart(month), incomeDay);
  const isSameMonth = (isoDate: string, range: PaydayCycleRange) => isDateInCycle(isoDate, range);
  const incomeCycleDate = (i: Income) => (isRefund(i) ? i.incomeDate : effectiveCycleDateForIncome(i, incomeDay));
  const confirmed = expenses.filter((e) => e.status === "confirmed" && !isInternalTransfer(e));
  const monthExpenses = confirmed.filter((e) => isSameMonth(e.expenseDate, cycle));
  const monthIncomes = incomes.filter((i) => isSameMonth(incomeCycleDate(i), cycle));
  const monthlyIncome = totalIncomes(monthIncomes);
  const monthlyGrossExpense = totalExpenses(monthExpenses);
  const monthlyRefund = monthIncomes.filter(isRefund).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;
  const monthlyExpense = (Math.round(monthlyGrossExpense * 100) - Math.round(monthlyRefund * 100)) / 100;
  const previousRefund = incomes.filter(i => isSameMonth(i.incomeDate, previousCycle) && isRefund(i)).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;

  return {
    cycle,
    monthlyIncome,
    monthlyExpense,
    monthlyGrossExpense,
    monthlyRefund,
    monthlyBalance: monthlyIncome - monthlyExpense,
    categoryExpense: categoryTotals(monthExpenses, monthIncomes.filter(isRefund)),
    previousCategoryExpense: categoryTotals(
      confirmed.filter((e) => isSameMonth(e.expenseDate, previousCycle)),
      incomes.filter((i) => isSameMonth(i.incomeDate, previousCycle) && isRefund(i))
    ),
    incomeFlow: monthFlow(
      monthlyIncome,
      monthIncomes.filter(i => !isInternalTransfer(i) && !isRefund(i)).length,
      totalIncomes(incomes.filter((i) => isSameMonth(incomeCycleDate(i), previousCycle)))
    ),
    expenseFlow: monthFlow(
      monthlyExpense,
      monthExpenses.length,
      totalExpenses(confirmed.filter((e) => isSameMonth(e.expenseDate, previousCycle))) - previousRefund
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
export function historyStart(
  month: string,
  now: Date,
  settings: { balanceAsOf: string; incomeDay?: number | null } | null,
  /** Oldest account opening balance date, when the balance comes from accounts. */
  oldestOpening: string | null = null
): string {
  const windowStart = recentMonthOptions(now, {
    back: SNAPSHOT_HISTORY_MONTHS - 1,
    ahead: 0,
  }).at(-1)!;
  // The selected month is the end of its own 12-month trend window, so an older month is not truncated.
  const monthWindowStart = recentMonthOptions(new Date(`${month.slice(0, 7)}-15T12:00:00+07:00`), {
    back: SNAPSHOT_HISTORY_MONTHS - 1,
    ahead: 0,
  }).at(-1)!;
  const balanceAsOf = settings ? settings.balanceAsOf : null;
  const statedDay = balanceAsOf
    ? toBangkokISODate(new Date(Date.parse(balanceAsOf)))
    : windowStart;
  const previousCycleStart = cycleOfMonth(previousMonthStart(month), settings?.incomeDay ?? null).start;
  return [windowStart, monthWindowStart, previousCycleStart, statedDay, ...(oldestOpening ? [oldestOpening] : [])].sort()[0];
}


/** What the API reads for one dashboard load. The window (`from`) is already applied: 12 months, the month before the selected one, the day the balance was stated and the oldest opening balance, whichever is earliest; pending expenses of any date. */
export type SnapshotInputs = {
  from: string;
  settings: FinancialSettings | null;
  accounts: FinancialAccount[];
  transfers: AccountTransfer[];
  expenses: Expense[];
  incomes: Income[];
  bills: RecurringBill[];
  installments: InstallmentState;
};

/** The snapshot of one month. `now` is injected so the dashboard and tests share one clock. */
export function composeSnapshot(inputs: SnapshotInputs, monthStart: string, now: Date): FinanceSnapshot {
  const month = normalizeMonthStart(monthStart);
  const { accounts, transfers, expenses, incomes, bills } = inputs;
  const financialSettings = inputs.settings;
  const usesAccounts = financialSettings?.balanceSource === "accounts";
  const installmentDues = unpaidInstallments(inputs.installments);

  const total: AccountsTotal | null = usesAccounts
    ? accountsTotal(accounts, expenses, incomes, transfers, toBangkokISODate(now), { excludeOffBudget: true })
    : null;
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
    ...summarizeMonth(expenses, incomes, month, financialSettings?.incomeDay ?? null),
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
          cardAccountIds: creditCardIds(accounts),
          cardStatementDays: cardStatementDays(accounts),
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
