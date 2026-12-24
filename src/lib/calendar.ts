// Cash flow calendar: turns one payday cycle of expenses, incomes, bills and installment terms into a Sunday-first grid of
// day summaries. Pure TypeScript (no React, no I/O). Money is added in satang (Math.round(amount * 100)) so
// 19.99 + 0.01 is exactly 20.00, then returned in baht.

import { todayInBangkok } from "@/lib/dates";
import type { CardDueRow } from "@/lib/card-statement";
import { billDueDatesISO } from "@/lib/finance-calc";
import { SHORT_MONTHS } from "@/lib/format";
import type { UnpaidInstallment } from "@/lib/installments";
import { isIncomeInCycle, type PaydayCycleRange } from "@/lib/payday-cycle";
import { isStatementRecord } from "@/lib/statement-record";
import { isInternalTransfer, isRefund } from "@/lib/transaction-analysis";
import type { Expense, Income, RecurringBill } from "@/types/finance";

export type CalendarFilter = "all" | "expense" | "income";
/** Where a row came from: a bank statement import, or typed by hand (cash). */
export type CalendarSourceFilter = "all" | "statement" | "cash";

export type CalendarBillDue = { bill: RecurringBill; amount: number };
export type CalendarInstallmentDue = { term: UnpaidInstallment; amount: number };

export type CalendarDaySummary = {
  /** YYYY-MM-DD */
  date: string;
  /** Day of the month, 1-31 */
  day: number;
  /** False for the padding days that complete the first and last week. Padding days carry no figures. */
  inMonth: boolean;
  isToday: boolean;
  /** "1 Dec" on the first day of a new month inside the cycle, and on the cycle's first day; otherwise null. */
  boundaryLabel: string | null;
  /** Baht, confirmed expenses only; internal transfers and cancelled rows are left out. */
  expense: number;
  income: number;
  /** income - expense */
  net: number;
  /** The day's expense as a share of the cycle's biggest spending day, 0-1: the length of the day's spend bar. */
  spendRatio: number;
  /** Confirmed and pending expenses of the day. Pending rows are listed here but never added to `expense`. */
  expenses: Expense[];
  incomes: Income[];
  billDues: CalendarBillDue[];
  installmentDues: CalendarInstallmentDue[];
};

export type CycleCalendarData = {
  range: PaydayCycleRange;
  totalIncome: number;
  totalExpense: number;
  net: number;
  incomeCount: number;
  expenseCount: number;
  /** Salaries paid early inside this cycle. Shown on their day, but counted in the next cycle's total. */
  salaryForNextCycle: Income[];
  /** Salaries paid early for this cycle, before it began. In the total, but on no day of the grid. */
  salaryPaidBeforeCycle: Income[];
  /** Days of the cycle that have already passed (today included) without a confirmed expense. */
  noSpendDays: number;
  /** Confirmed expenses per day over the days that have passed (the whole cycle once it is over). */
  avgDailyExpense: number;
  /** Whole weeks, Sunday to Saturday. Days outside the cycle pad the first and last week. */
  cells: CalendarDaySummary[];
  /** Days of the cycle only, keyed by YYYY-MM-DD. */
  byDate: Record<string, CalendarDaySummary>;
};

const DAY_MS = 86_400_000;
const toSatang = (amount: number) => Math.round(amount * 100);
const toBaht = (satang: number) => satang / 100;

/** Moves a UTC date by whole days. Dates are built in UTC so the host timezone never shifts them. */
const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);
const isoOf = (date: Date) => date.toISOString().slice(0, 10);
const utcDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

const matchesSource = (row: Expense | Income, source: CalendarSourceFilter) =>
  source === "all" || (source === "statement") === isStatementRecord(row);

type DayAccumulator = { expenseSatang: number; incomeSatang: number; summary: CalendarDaySummary };

export function buildCycleCalendar(
  range: PaydayCycleRange,
  expenses: Expense[],
  incomes: Income[],
  bills: RecurringBill[],
  installmentDues: UnpaidInstallment[],
  todayISO: string,
  source: CalendarSourceFilter = "all",
  cardDues: CardDueRow[] = [],
  incomeDay: number | null = null
): CycleCalendarData {
  const first = utcDate(range.start);
  const last = utcDate(range.end);
  const gridStart = addDays(first, -first.getUTCDay());
  const gridEnd = addDays(last, 6 - last.getUTCDay());
  const cellCount = (gridEnd.getTime() - gridStart.getTime()) / DAY_MS + 1;

  const days: DayAccumulator[] = [];
  const byDate: Record<string, CalendarDaySummary> = {};
  const accumulatorByDate = new Map<string, DayAccumulator>();
  for (let index = 0; index < cellCount; index++) {
    const date = addDays(gridStart, index);
    const iso = isoOf(date);
    const inCycle = iso >= range.start && iso <= range.end;
    const startsMonth = date.getUTCDate() === 1 || iso === range.start;
    const summary: CalendarDaySummary = {
      date: iso,
      day: date.getUTCDate(),
      inMonth: inCycle,
      isToday: iso === todayISO,
      boundaryLabel: inCycle && startsMonth ? `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}` : null,
      expense: 0,
      income: 0,
      net: 0,
      spendRatio: 0,
      expenses: [],
      incomes: [],
      billDues: [],
      installmentDues: [],
    };
    const accumulator = { expenseSatang: 0, incomeSatang: 0, summary };
    days.push(accumulator);
    if (inCycle) {
      byDate[iso] = summary;
      accumulatorByDate.set(iso, accumulator);
    }
  }

  let totalExpenseSatang = 0;
  let totalIncomeSatang = 0;
  let expenseCount = 0;
  let incomeCount = 0;
  const salaryForNextCycle: Income[] = [];
  const salaryPaidBeforeCycle: Income[] = [];

  for (const expense of expenses) {
    const day = accumulatorByDate.get(expense.expenseDate);
    if (!day || expense.status === "cancelled" || isInternalTransfer(expense) || !matchesSource(expense, source)) continue;
    day.summary.expenses.push(expense);
    if (expense.status !== "confirmed") continue; // pending: shown in the day's list, not in any total
    day.expenseSatang += toSatang(expense.amount);
    totalExpenseSatang += toSatang(expense.amount);
    expenseCount++;
  }

  for (const income of incomes) {
    if (isInternalTransfer(income) || !matchesSource(income, source)) continue;
    // The total follows the cycle the income counts in, the grid follows the day the money arrived.
    const countsInCycle = isIncomeInCycle(income, range, incomeDay);
    if (countsInCycle && !isRefund(income)) {
      totalIncomeSatang += toSatang(income.amount);
      incomeCount++;
    }
    const day = accumulatorByDate.get(income.incomeDate);
    if (!day) {
      if (countsInCycle) salaryPaidBeforeCycle.push(income);
      continue;
    }
    if (!countsInCycle) salaryForNextCycle.push(income);
    day.summary.incomes.push(income);
    // Refunds reduce net spending instead of inflating income (matches Dashboard and Reports).
    if (isRefund(income)) {
      day.expenseSatang -= toSatang(income.amount);
      totalExpenseSatang -= toSatang(income.amount);
      continue;
    }
    day.incomeSatang += toSatang(income.amount);
  }

  // Bills, credit card statements and installment terms are reminders, not money that moved: they never touch a total.
  for (const bill of bills) {
    if (!bill.isActive) continue;
    // A bill saved today has no reminders for days before it existed.
    const since = bill.createdAt ? todayInBangkok(new Date(bill.createdAt)) : null;
    for (const dueISO of billDueDatesISO(bill, range.start, range.end)) {
      if (since && dueISO < since) continue;
      accumulatorByDate.get(dueISO)?.summary.billDues.push({ bill, amount: bill.amount });
    }
  }
  for (const card of cardDues) {
    const day = accumulatorByDate.get(card.dueDate);
    if (!day) continue;
    const dueDay = Number(card.dueDate.slice(8, 10));
    day.summary.billDues.push({
      bill: {
        id: `card-due:${card.id}`,
        userId: "",
        name: `${card.name} balance`,
        amount: card.amount,
        frequency: "monthly",
        dueDay,
        dueMonth: null,
        category: "บัตรเครดิต",
        isActive: true,
        cardAccountId: card.id,
      },
      amount: card.amount,
    });
  }
  for (const term of installmentDues) {
    accumulatorByDate.get(term.dueDate)?.summary.installmentDues.push({ term, amount: term.amount });
  }

  const biggestDaySatang = Math.max(0, ...days.map(day => day.expenseSatang));
  let elapsedDays = 0;
  let noSpendDays = 0;
  let elapsedExpenseSatang = 0;
  for (const day of days) {
    const { summary } = day;
    summary.expense = toBaht(day.expenseSatang);
    summary.income = toBaht(day.incomeSatang);
    summary.net = toBaht(day.incomeSatang - day.expenseSatang);
    summary.spendRatio = biggestDaySatang > 0 ? day.expenseSatang / biggestDaySatang : 0;
    if (!summary.inMonth || summary.date > todayISO) continue;
    elapsedDays++;
    elapsedExpenseSatang += day.expenseSatang;
    if (day.expenseSatang === 0) noSpendDays++;
  }

  return {
    range,
    totalIncome: toBaht(totalIncomeSatang),
    totalExpense: toBaht(totalExpenseSatang),
    net: toBaht(totalIncomeSatang - totalExpenseSatang),
    incomeCount,
    expenseCount,
    salaryForNextCycle,
    salaryPaidBeforeCycle,
    noSpendDays,
    avgDailyExpense: elapsedDays > 0 ? toBaht(elapsedExpenseSatang) / elapsedDays : 0,
    cells: days.map(day => day.summary),
    byDate,
  };
}

/** Years that have data, plus the current one, newest first. */
export function availableCalendarYears(expenses: Expense[], incomes: Income[], currentYear: number): number[] {
  const years = new Set<number>([currentYear]);
  for (const expense of expenses) years.add(Number(expense.expenseDate.slice(0, 4)));
  for (const income of incomes) years.add(Number(income.incomeDate.slice(0, 4)));
  return [...years].filter(Number.isFinite).sort((a, b) => b - a);
}

/** Short amount for a grid cell: 850 -> "850", 12,500 -> "12.5k", 1,200,000 -> "1.2M". */
export function formatCompactBaht(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000)}M`;
  if (abs >= 1_000) return `${sign}${trim(abs / 1_000)}k`;
  return `${sign}${Math.round(abs * 100) / 100}`;
}
