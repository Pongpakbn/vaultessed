// Safe-to-spend — a PURE function, no I/O, no React, no AI: given the
// user's settings, recurring bills, recorded transactions and "now", it
// returns a fully explainable breakdown. Deterministic → unit-testable.
//
// Formula:
//   liveBalance = currentBalance − spentSinceBalance + receivedSinceBalance
//   safeToSpend = liveBalance + expectedIncome − upcomingBills
//                 − safetyBuffer − plannedSavings
//
// The value is NOT clamped: a negative result is shown as-is so the
// shortfall explains itself; status is then "at_risk".
//
// Rules (chosen to be precise and testable):
//   • currentBalance is what the user stated at balanceAsOf. A
//     transaction adjusts it when it is dated after that Bangkok day,
//     or dated that same day and recorded after the statement. An
//     older-dated entry recorded later was already in the stated
//     balance. Expenses count only when confirmed.
//   • The next income date is the monthly payday when incomeDay is set
//     (it moves on by itself, see nextPaydayISO), else the one-off
//     nextIncomeDate.
//   • expectedIncome counts nextIncomeAmount while its date is still
//     ahead (>= today) and it is not recorded yet (paydayReceived: an
//     income on/after the date, or at least half the amount up to 7
//     days early); once recorded it lives in receivedSinceBalance.
//   • upcomingBills sums EVERY unpaid due date of each active bill in
//     [today, windowEnd], where windowEnd = the next income date (when
//     it counts) or the last day of the current month otherwise.
//   • plannedSavings is money the user means to set aside before the
//     next income, so it is not spendable either. The caution zone
//     stays [0, safetyBuffer].

import {
  bangkokEndOfMonthISO,
  billDueDatesISO,
  nextPaydayISO,
  paydayReceived,
  toBangkokISODate,
} from "@/lib/finance-calc";
import type {
  Expense,
  Income,
  RecurringBill,
  SafeToSpendResult,
} from "@/types/finance";

export type SafeToSpendInput = {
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
  bills: Pick<RecurringBill, "amount" | "dueDay" | "isActive" | "lastPaidDueDate">[];
  expenses: Pick<Expense, "amount" | "status" | "expenseDate" | "createdAt">[];
  incomes: Pick<Income, "amount" | "incomeDate" | "createdAt">[];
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
  const afterStatement = (date: string, createdAt: string) =>
    date > statedDay || (date === statedDay && Date.parse(createdAt) > statedAt);

  let spentSinceBalance = 0;
  for (const expense of expenses) {
    if (
      expense.status === "confirmed" &&
      afterStatement(expense.expenseDate, expense.createdAt)
    ) {
      spentSinceBalance += expense.amount;
    }
  }
  let receivedSinceBalance = 0;
  for (const income of incomes) {
    if (afterStatement(income.incomeDate, income.createdAt)) {
      receivedSinceBalance += income.amount;
    }
  }
  const liveBalance = currentBalance - spentSinceBalance + receivedSinceBalance;

  const nextIncomeDate =
    incomeDay != null
      ? nextPaydayISO(incomeDay, nextIncomeAmount, incomes, now)
      : input.nextIncomeDate;

  const incomeAhead =
    nextIncomeDate != null &&
    nextIncomeAmount != null &&
    nextIncomeDate >= today &&
    !paydayReceived(nextIncomeDate, nextIncomeAmount, incomes);
  const expectedIncome = incomeAhead ? nextIncomeAmount : 0;

  const windowEnd =
    incomeAhead && nextIncomeDate != null
      ? nextIncomeDate
      : bangkokEndOfMonthISO(now);

  let upcomingBills = 0;
  for (const bill of bills) {
    if (!bill.isActive) continue;
    upcomingBills += billDueDatesISO(bill, today, windowEnd).length * bill.amount;
  }

  const safeToSpend =
    liveBalance + expectedIncome - upcomingBills - safetyBuffer - plannedSavings;

  const status: SafeToSpendResult["status"] =
    safeToSpend < 0
      ? "at_risk"
      : safeToSpend <= safetyBuffer
        ? "caution"
        : "safe";

  return {
    currentBalance,
    balanceAsOf,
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
  };
}
