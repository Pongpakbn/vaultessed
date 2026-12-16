// Current spendable cash excludes expected income. Forecasts are displayed separately.
// Reserve all unpaid occurrences since creation (or the last paid occurrence),
// through the next expected income date or month-end. Never discard old arrears.
// Only recorded salary totals in a bounded payday window can complete payday.
// Transactions dated after today are excluded from live cash.

import {
  bangkokEndOfMonthISO,
  billDueDatesISO,
  nextPaydayISO,
  paydayReceived,
  toBangkokISODate,
  unpaidBillStartISO,
  receivedSalaryForPayday,
} from "@/lib/finance-calc";
import type {
  Expense,
  Income,
  RecurringBill,
  SafeToSpendResult,
} from "@/types/finance";
import { isInternalTransfer, relationToBalance } from "../transaction-analysis";
import type { InstallmentTerm } from "../installments";

export type SafeToSpendInput = {
  /** Only unpaid terms from active, finite installment plans. */
  installments?: InstallmentTerm[];
  /** When set, the balance is the total of the user's accounts and currentBalance/balanceAsOf are not used. */
  accountsBalance?: { liveBalance: number; unplaced: number };
  currentBalance: number;
  /** ISO datetime the balance was stated. */
  balanceAsOf: string;
  safetyBuffer: number;
  plannedSavings: number;
  /** Day of month (1–31) of a monthly income; wins over nextIncomeDate. */
  incomeDay: number | null;
  /** ISO date (YYYY-MM-DD) or null when not set. */
  nextIncomeDate: string | null;
  nextIncomeAmount: number | null;
  bills: (Pick<RecurringBill, "amount" | "dueDay" | "isActive"> & Partial<Pick<RecurringBill, "lastPaidDueDate" | "createdAt" | "frequency" | "dueMonth" | "cardAccountId">>)[];
  expenses: (Pick<Expense, "amount" | "status" | "expenseDate" | "createdAt"> & Partial<Pick<Expense, "occurredAt" | "statementOrigin" | "analysis">>)[];
  incomes: (Pick<Income, "amount" | "incomeDate" | "createdAt"> & Partial<Pick<Income, "incomeType" | "occurredAt" | "statementOrigin" | "analysis">>)[];
  /** Injected clock — pass explicitly for deterministic tests. */
  now: Date;
};

/**
 * Computes the safe-to-spend breakdown. Pure: same inputs → same
 * outputs, no side effects.
 */
export function calculateSafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const {
    currentBalance,
    balanceAsOf,
    safetyBuffer,
    plannedSavings,
    incomeDay,
    nextIncomeAmount,
    bills,
    expenses,
    incomes,
    now,
  } = input;

  const today = toBangkokISODate(now);
  const statedAt = Date.parse(balanceAsOf);
  const statedDay = toBangkokISODate(new Date(statedAt));
  let balanceReviewCount = 0;

  const fromAccounts = input.accountsBalance;
  let spentSinceBalance = 0;
  for (const expense of fromAccounts ? [] : expenses) {
    if (
      expense.status === "confirmed" &&
      expense.expenseDate <= today && !isInternalTransfer(expense)
    ) {
      const relation = relationToBalance(expense, expense.expenseDate, balanceAsOf, statedDay);
      if (relation === "review") balanceReviewCount++;
      if (relation === "after") spentSinceBalance += expense.amount;
    }
  }
  let receivedSinceBalance = 0;
  for (const income of fromAccounts ? [] : incomes) {
    if (income.incomeDate <= today && !isInternalTransfer(income)) {
      const relation = relationToBalance(income, income.incomeDate, balanceAsOf, statedDay);
      if (relation === "review") balanceReviewCount++;
      if (relation === "after") receivedSinceBalance += income.amount;
    }
  }
  if (fromAccounts) balanceReviewCount = fromAccounts.unplaced;
  const liveBalance = fromAccounts ? fromAccounts.liveBalance : currentBalance - spentSinceBalance + receivedSinceBalance;

  const nextIncomeDate =
    incomeDay != null
      ? nextPaydayISO(incomeDay, nextIncomeAmount, incomes, now)
      : input.nextIncomeDate;

  const incomeAhead =
    nextIncomeDate != null &&
    nextIncomeAmount != null &&
    nextIncomeDate >= today &&
    !paydayReceived(nextIncomeDate, nextIncomeAmount, incomes, today);
  const expectedIncome = incomeAhead && nextIncomeDate
    ? Math.max(0, nextIncomeAmount! - receivedSalaryForPayday(nextIncomeDate, incomes, today))
    : 0;

  const windowEnd =
    incomeAhead && nextIncomeDate != null
      ? nextIncomeDate
      : bangkokEndOfMonthISO(now);

  let upcomingBills = 0;
  let overdueBills = 0;
  for (const bill of bills) {
    if (!bill.isActive) continue;
    // With the balance from accounts, a credit card's debt has already lowered it: its bill is not set aside again.
    if (fromAccounts && bill.cardAccountId) continue;
    const dates = billDueDatesISO(bill, unpaidBillStartISO(bill, today), windowEnd);
    upcomingBills += dates.length * bill.amount;
    overdueBills += dates.filter(date => date < today).length * bill.amount;
  }
  for (const term of input.installments ?? []) {
    if (term.dueDate <= windowEnd) {
      upcomingBills += term.amount;
      if (term.dueDate < today) overdueBills += term.amount;
    }
  }

  const safeToSpend =
    liveBalance - upcomingBills - safetyBuffer - plannedSavings;

  // Negative wins over "needs review": an overdrawn plan must never read as merely "caution".
  // The caution zone up to safetyBuffer is deliberate (tests 5-8), so the buffer is NOT dropped from this comparison.
  const status: SafeToSpendResult["status"] =
    safeToSpend < 0
      ? "at_risk"
      : balanceReviewCount > 0 || safeToSpend <= safetyBuffer
        ? "caution"
        : "safe";

  return {
    balanceSource: fromAccounts ? "accounts" : "manual",
    ...(fromAccounts ? { unplacedEntries: fromAccounts.unplaced } : {}),
    currentBalance: fromAccounts ? fromAccounts.liveBalance : currentBalance,
    balanceAsOf: fromAccounts ? now.toISOString() : balanceAsOf,
    spentSinceBalance,
    receivedSinceBalance,
    liveBalance,
    expectedIncome,
    upcomingBills,
    safetyBuffer,
    plannedSavings,
    nextIncomeDate,
    safeToSpend,
    status,
    projectedAfterIncome: safeToSpend + expectedIncome,
    overdueBills,
    windowEnd,
    balanceReviewCount,
  };
}
