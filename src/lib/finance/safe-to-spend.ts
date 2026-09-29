// Safe-to-spend — a PURE function, no I/O, no React, no AI: given the
// user's manual settings, their recurring bills, and "now", it returns
// a fully explainable breakdown. Deterministic → unit-testable.
//
// Formula (spec):
//   safeToSpend = currentBalance + expectedIncome − upcomingBills − safetyBuffer
//
// The value is NOT clamped: a negative result is shown as-is so the
// shortfall explains itself; status is then "at_risk".
//
// Window rules (chosen to be precise and testable):
//   • expectedIncome counts nextIncomeAmount only when its date is
//     still ahead (>= today); a passed date contributes 0.
//   • upcomingBills sums ACTIVE bills whose NEXT due date falls in
//     [today, windowEnd], where windowEnd = next income date (when
//     known and ahead) or the last day of the current month otherwise.
//     Next-due-date computation clamps due_day 29–31 to short months.

import { nextDueDateISO } from "@/lib/finance-calc";
import type { SafeToSpendResult } from "@/types/finance";

/** The bill fields the calculation needs (keeps tests lightweight). */
export type SafeToSpendBill = {
  amount: number;
  /** Day of month, 1–31 */
  dueDay: number;
  isActive: boolean;
};

export type SafeToSpendInput = {
  currentBalance: number;
  safetyBuffer: number;
  /** ISO date (YYYY-MM-DD) or null when not set. */
  nextIncomeDate: string | null;
  nextIncomeAmount: number | null;
  bills: SafeToSpendBill[];
  /** Injected clock — pass explicitly for deterministic tests. */
  now: Date;
};

/** Local-timezone "YYYY-MM-DD" for the given date. */
function toISODate(date: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** ISO date of the LAST day of the given date's month. */
function endOfMonthISO(date: Date): string {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return toISODate(lastDay);
}

/**
 * Computes the safe-to-spend breakdown. Pure: same inputs → same
 * outputs, no side effects.
 */
export function calculateSafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const { currentBalance, safetyBuffer, nextIncomeDate, nextIncomeAmount, bills, now } =
    input;

  const today = toISODate(now);

  // Income that has not arrived yet counts; a passed date does not.
  const incomeAhead =
    nextIncomeDate != null &&
    nextIncomeAmount != null &&
    nextIncomeDate >= today;
  const expectedIncome = incomeAhead ? nextIncomeAmount : 0;

  // Window: until the next income date if it lies ahead, otherwise the
  // rest of the current month.
  const windowEnd =
    incomeAhead && nextIncomeDate != null ? nextIncomeDate : endOfMonthISO(now);

  let upcomingBills = 0;
  for (const bill of bills) {
    if (!bill.isActive) continue;
    const dueDate = nextDueDateISO(
      {
        id: "b",
        userId: "u",
        name: "",
        amount: bill.amount,
        dueDay: bill.dueDay,
        category: "",
        isActive: bill.isActive,
      },
      now
    );
    if (dueDate >= today && dueDate <= windowEnd) {
      upcomingBills += bill.amount;
    }
  }

  const safeToSpend =
    currentBalance + expectedIncome - upcomingBills - safetyBuffer;

  const status: SafeToSpendResult["status"] =
    safeToSpend < 0
      ? "at_risk"
      : safeToSpend <= safetyBuffer
        ? "caution"
        : "safe";

  return {
    currentBalance,
    expectedIncome,
    upcomingBills,
    safetyBuffer,
    safeToSpend,
    status,
  };
}
