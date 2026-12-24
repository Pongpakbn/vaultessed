// Current spendable cash excludes expected income. Forecasts are displayed separately.
// Reserve all unpaid occurrences since creation (or the last paid occurrence),
// through the next expected income date or month-end. Never discard old arrears.
// Only recorded salary totals in a bounded payday window can complete payday.
// Transactions dated after today are excluded from live cash.
// Entries that may already be in the typed balance are counted the careful way: expenses taken off, incomes left out.

import {
  addDaysISO,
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
import { isInternalTransfer, isRefund, relationToBalance } from "../transaction-analysis";
import { cardBillCycle } from "../card-statement";
import type { InstallmentTerm } from "../installments";

export type SafeToSpendInput = {
  /** Only unpaid terms from active, finite installment plans. */
  installments?: (InstallmentTerm & { accountId?: string | null })[];
  /** Credit card account IDs: in accounts balance mode, card-linked installment terms are skipped to avoid double-counting. */
  cardAccountIds?: ReadonlySet<string>;
  /** Statement day per credit card ID: with a typed balance, decides which card charges a card bill covers. A card without one has its bills set aside in full. */
  cardStatementDays?: ReadonlyMap<string, number>;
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
  bills: (Pick<RecurringBill, "amount" | "dueDay" | "isActive"> & Partial<Pick<RecurringBill, "lastPaidDueDate" | "paidPeriods" | "settledThrough" | "createdAt" | "frequency" | "dueMonth" | "cardAccountId">>)[];
  expenses: (Pick<Expense, "amount" | "status" | "expenseDate" | "createdAt"> & Partial<Pick<Expense, "occurredAt" | "statementOrigin" | "analysis">>)[];
  incomes: (Pick<Income, "amount" | "incomeDate" | "createdAt"> & Partial<Pick<Income, "incomeType" | "occurredAt" | "statementOrigin" | "analysis">>)[];
  /** Injected clock — pass explicitly for deterministic tests. */
  now: Date;
};

/** How far past the window the bills that wait for the next income are looked up. */
const DAYS_AFTER_WINDOW = 14;

const toSatang = (value: number) => Math.round(value * 100);
const toBaht = (satang: number) => satang / 100;

type CardEntry = { accountId: string; date: string; unusedSatang: number };

/** Uses up the entries in order, up to the limit, and returns how much was used. */
function takeSatang(entries: CardEntry[], limitSatang: number): number {
  let usedSatang = 0;
  for (const entry of entries) {
    const takenSatang = Math.min(entry.unusedSatang, limitSatang - usedSatang);
    entry.unusedSatang -= takenSatang;
    usedSatang += takenSatang;
  }
  return usedSatang;
}

/** Payments recorded for a bill. Without a list (before migration 053) only the newest one is known, at the bill's amount. */
function cardBillPayments(bill: SafeToSpendInput["bills"][number]): { dueDate: string; amount: number }[] {
  if (bill.paidPeriods) return bill.paidPeriods;
  return bill.lastPaidDueDate ? [{ dueDate: bill.lastPaidDueDate, amount: bill.amount }] : [];
}

/**
 * Computes the safe-to-spend breakdown. Pure: same inputs → same
 * outputs, no side effects.
 */
export function calculateSafeToSpend(
  input: SafeToSpendInput
): SafeToSpendResult & { pendingExpenseCount: number; pendingExpenseTotal: number } {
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

  let pendingExpenseCount = 0;
  let pendingExpenseTotalSatang = 0;
  for (const expense of expenses) {
    if (expense.status === "pending" && expense.expenseDate <= today && !isInternalTransfer(expense)) {
      pendingExpenseCount++;
      pendingExpenseTotalSatang += toSatang(expense.amount);
    }
  }

  const fromAccounts = input.accountsBalance;
  let spentSinceBalanceSatang = 0;
  let unclearExpensesSatang = 0;
  // Charges already taken off the typed balance, so the card bill that covers them does not take them off again.
  const deductedCharges: CardEntry[] = [];
  // Refunds already added back to the typed balance: that part of the charges is no longer deducted.
  const returnedRefunds: CardEntry[] = [];
  for (const expense of fromAccounts ? [] : expenses) {
    if (
      expense.status === "confirmed" &&
      expense.expenseDate <= today && !isInternalTransfer(expense)
    ) {
      const relation = relationToBalance(expense, expense.expenseDate, balanceAsOf, statedDay);
      if (relation === "review") {
        balanceReviewCount++;
        unclearExpensesSatang += toSatang(expense.amount);
      }
      if (relation === "after") spentSinceBalanceSatang += toSatang(expense.amount);
      if (relation !== "included") {
        const accountId = expense.analysis?.accountId;
        if (accountId) deductedCharges.push({ accountId, date: expense.expenseDate, unusedSatang: toSatang(expense.amount) });
      }
    }
  }
  let receivedSinceBalanceSatang = 0;
  let unclearIncomesSatang = 0;
  for (const income of fromAccounts ? [] : incomes) {
    if (income.incomeDate <= today && !isInternalTransfer(income)) {
      const relation = relationToBalance(income, income.incomeDate, balanceAsOf, statedDay);
      if (relation === "review") {
        balanceReviewCount++;
        unclearIncomesSatang += toSatang(income.amount);
      }
      if (relation === "after") {
        receivedSinceBalanceSatang += toSatang(income.amount);
        const accountId = income.analysis?.accountId;
        if (accountId && isRefund(income)) returnedRefunds.push({ accountId, date: income.incomeDate, unusedSatang: toSatang(income.amount) });
      }
    }
  }
  if (fromAccounts) balanceReviewCount = fromAccounts.unplaced;
  const liveBalanceSatang = fromAccounts
    ? toSatang(fromAccounts.liveBalance)
    : toSatang(currentBalance) - spentSinceBalanceSatang - unclearExpensesSatang + receivedSinceBalanceSatang;

  const nextIncomeDate =
    incomeDay != null
      ? nextPaydayISO(incomeDay, nextIncomeAmount, incomes, now)
      : input.nextIncomeDate;

  const paydayAhead =
    nextIncomeDate != null &&
    nextIncomeDate >= today &&
    !paydayReceived(nextIncomeDate, nextIncomeAmount, incomes, today);
  const incomeAhead = paydayAhead && nextIncomeAmount != null;
  const expectedIncomeSatang =
    incomeAhead && nextIncomeDate
      ? Math.max(0, toSatang(nextIncomeAmount!) - toSatang(receivedSalaryForPayday(nextIncomeDate, nextIncomeAmount, incomes, today)))
      : 0;

  // Decouple windowEnd from nextIncomeAmount so incomeDay alone still reserves bills up to the next payday.
  const windowEnd =
    paydayAhead && nextIncomeDate != null
      ? nextIncomeDate
      : bangkokEndOfMonthISO(now);

  /** This card's entries that are part of the bill due on dueDate. */
  const inCardCycle = (entries: CardEntry[], cardAccountId: string, dueDate: string, statementDay: number) => {
    const cycle = cardBillCycle(dueDate, statementDay);
    return entries.filter(entry => entry.accountId === cardAccountId && entry.date > cycle.after && entry.date <= cycle.through);
  };

  // A paid card bill uses its cycle's charges first, so another bill of the same card cannot count on them.
  for (const bill of bills) {
    const statementDay = bill.cardAccountId ? input.cardStatementDays?.get(bill.cardAccountId) : undefined;
    if (!bill.cardAccountId || !statementDay) continue;
    for (const payment of cardBillPayments(bill)) {
      const charges = inCardCycle(deductedCharges, bill.cardAccountId, payment.dueDate, statementDay);
      const chargedSatang = charges.reduce((sum, charge) => sum + charge.unusedSatang, 0);
      // Refunds lower the charges. A refund above them stays, for the unpaid bill that sets it aside.
      takeSatang(charges, takeSatang(inCardCycle(returnedRefunds, bill.cardAccountId, payment.dueDate, statementDay), chargedSatang));
      takeSatang(charges, toSatang(payment.amount));
    }
  }

  const cardsNeedingStatementDay = new Set<string>();
  /** What a bill still needs set aside: a card bill leaves out its cycle's charges less refunds, each used by one bill only. */
  const billReserveSatang = (bill: SafeToSpendInput["bills"][number], dueDate: string) => {
    const amountSatang = toSatang(bill.amount);
    if (!bill.cardAccountId) return amountSatang;
    const statementDay = input.cardStatementDays?.get(bill.cardAccountId);
    if (!statementDay) {
      // The bill may be older debt, so no charge is assumed to be in it. Any statement day puts its charges within two months before the due date.
      const earliest = cardBillCycle(dueDate, Number(dueDate.slice(8))).after;
      if (deductedCharges.some(charge => charge.accountId === bill.cardAccountId && charge.date > earliest && charge.date < dueDate)) cardsNeedingStatementDay.add(bill.cardAccountId);
      return amountSatang;
    }
    const charges = inCardCycle(deductedCharges, bill.cardAccountId, dueDate, statementDay);
    const refundedSatang = takeSatang(inCardCycle(returnedRefunds, bill.cardAccountId, dueDate, statementDay), Infinity);
    // A refund above the charges raised the typed balance without any cash coming in, so that part is set aside as well.
    const refundAboveChargesSatang = refundedSatang - takeSatang(charges, refundedSatang);
    return amountSatang + refundAboveChargesSatang - takeSatang(charges, amountSatang);
  };

  let upcomingBillsSatang = 0;
  let overdueBillsSatang = 0;
  for (const bill of bills) {
    if (!bill.isActive) continue;
    // With the balance from accounts, a credit card's debt has already lowered it: its bill is not set aside again.
    if (fromAccounts && bill.cardAccountId) continue;
    const dates = billDueDatesISO(bill, unpaidBillStartISO(bill, today), windowEnd);
    for (const date of dates) {
      const reserveSatang = billReserveSatang(bill, date);
      upcomingBillsSatang += reserveSatang;
      if (date < today) overdueBillsSatang += reserveSatang;
    }
  }
  for (const term of input.installments ?? []) {
    if (fromAccounts && term.accountId && input.cardAccountIds?.has(term.accountId)) continue;
    if (term.dueDate <= windowEnd) {
      const amountSatang = toSatang(term.amount);
      upcomingBillsSatang += amountSatang;
      if (term.dueDate < today) overdueBillsSatang += amountSatang;
    }
  }

  // Read before the bills after the window, which are not set aside and so need no statement day.
  const cardIdsNeedingStatementDay = [...cardsNeedingStatementDay];
  const afterWindow = { from: addDaysISO(windowEnd, 1), through: addDaysISO(windowEnd, DAYS_AFTER_WINDOW) };
  let billsAfterWindowSatang = 0;
  for (const bill of bills) {
    if (!bill.isActive || (fromAccounts && bill.cardAccountId)) continue;
    const unpaidFrom = unpaidBillStartISO(bill, today);
    const dates = billDueDatesISO(bill, unpaidFrom > afterWindow.from ? unpaidFrom : afterWindow.from, afterWindow.through);
    for (const date of dates) billsAfterWindowSatang += billReserveSatang(bill, date);
  }
  for (const term of input.installments ?? []) {
    if (fromAccounts && term.accountId && input.cardAccountIds?.has(term.accountId)) continue;
    if (term.dueDate >= afterWindow.from && term.dueDate <= afterWindow.through) billsAfterWindowSatang += toSatang(term.amount);
  }

  const safeToSpendSatang =
    liveBalanceSatang - upcomingBillsSatang - toSatang(safetyBuffer) - toSatang(plannedSavings);
  const safeToSpend = toBaht(safeToSpendSatang);
  const liveBalance = toBaht(liveBalanceSatang);
  const expectedIncome = toBaht(expectedIncomeSatang);
  const upcomingBills = toBaht(upcomingBillsSatang);
  const overdueBills = toBaht(overdueBillsSatang);

  // Negative wins over "needs review": an overdrawn plan must never read as merely "caution".
  // The caution zone up to safetyBuffer is deliberate (tests 5-8), so the buffer is NOT dropped from this comparison.
  const status: SafeToSpendResult["status"] =
    safeToSpendSatang < 0
      ? "at_risk"
      : balanceReviewCount > 0 || safeToSpendSatang <= toSatang(safetyBuffer)
        ? "caution"
        : "safe";

  return {
    balanceSource: fromAccounts ? "accounts" : "manual",
    ...(fromAccounts ? { unplacedEntries: fromAccounts.unplaced } : {}),
    currentBalance: fromAccounts ? liveBalance : currentBalance,
    balanceAsOf: fromAccounts ? now.toISOString() : balanceAsOf,
    spentSinceBalance: toBaht(spentSinceBalanceSatang),
    receivedSinceBalance: toBaht(receivedSinceBalanceSatang),
    unclearExpenses: toBaht(unclearExpensesSatang),
    unclearIncomes: toBaht(unclearIncomesSatang),
    liveBalance,
    expectedIncome,
    upcomingBills,
    safetyBuffer,
    plannedSavings,
    nextIncomeDate,
    safeToSpend,
    status,
    projectedAfterIncome: toBaht(safeToSpendSatang + expectedIncomeSatang),
    overdueBills,
    windowEnd,
    billsAfterWindow: { amount: toBaht(billsAfterWindowSatang), through: afterWindow.through },
    balanceReviewCount,
    cardsNeedingStatementDay: cardIdsNeedingStatementDay,
    pendingExpenseCount,
    pendingExpenseTotal: toBaht(pendingExpenseTotalSatang),
  };
}

/**
 * The balance the cash flow charts end on, or null when they have none to end on. With the balance from accounts, entries
 * without an account are not in it, so a line through them would not add up.
 */
export function chartEndBalance(result: SafeToSpendResult | null | undefined): number | null {
  if (!result || (result.balanceSource === "accounts" && (result.balanceReviewCount ?? 0) > 0)) return null;
  return result.liveBalance;
}
