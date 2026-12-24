// Pure calculation helpers over the domain types. No React, no I/O —
// everything takes its inputs (including "now") as arguments so results
// are deterministic and testable.
//
// The financial calendar is the BANGKOK calendar day, whatever timezone
// the process runs in: these functions run in the browser (Thailand)
// AND on the server (Vercel = UTC), and "today"/month boundaries must
// not flip depending on the host.

import type {
  BillFrequency,
  Expense,
  ExpenseStatus,
  Income,
  RecurringBill,
} from "@/types/finance";
import { todayInBangkok } from "@/lib/dates";
import { formatDayMonth, formatMonthLabel } from "@/lib/format";
import {
  currentCycleMonthStart,
  currentPaydayCycle,
  cycleDays,
  effectiveCycleDateForIncome,
  getPaydayCycleRange,
  isDateInCycle,
} from "@/lib/payday-cycle";
import { expenseCategory, isInternalTransfer, isRefund } from "./transaction-analysis";

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Bangkok calendar parts of an instant (UTC+7, no DST). */
function bkkParts(now: Date): {
  year: number;
  monthIndex: number;
  day: number;
} {
  const [year, month, day] = todayInBangkok(now).split("-").map(Number);
  return { year, monthIndex: month - 1, day };
}

/** "YYYY-MM" of the Bangkok calendar month the instant falls in. */
export function monthKeyOf(date: Date): string {
  return todayInBangkok(date).slice(0, 7);
}

/**
 * Month picker window as "YYYY-MM-01" values, newest first. The
 * dashboard and budgets use the default 5 months back and 1 ahead.
 */
export function recentMonthOptions(
  now: Date = new Date(),
  { back = 5, ahead = 1 }: { back?: number; ahead?: number } = {}
): string[] {
  const { year, monthIndex } = bkkParts(now);
  const options: string[] = [];
  for (let offset = -back; offset <= ahead; offset++) {
    const month = new Date(Date.UTC(year, monthIndex + offset, 1));
    options.push(
      `${month.getUTCFullYear()}-${pad2(month.getUTCMonth() + 1)}-01`
    );
  }
  return options.reverse();
}

/** First day of the month after a "YYYY-MM-01" (Dec → Jan). */
export function nextMonthStart(monthStart: string): string {
  const [year, month] = monthStart.split("-").map(Number);
  // month is 1-based here, so its value IS next month's 0-based index.
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

/** Current reports stop today; other months/cycles include their final Bangkok day. */
export function reportDateForMonth(
  monthStart: string,
  now: Date,
  incomeDay: number | null = null
): Date {
  if (incomeDay != null && incomeDay > 1) {
    const today = toBangkokISODate(now);
    if (monthStart === currentCycleMonthStart(today, incomeDay)) return now;
    const range = getPaydayCycleRange(
      Number(monthStart.slice(0, 4)),
      Number(monthStart.slice(5, 7)),
      incomeDay
    );
    return new Date(`${range.end}T12:00:00Z`);
  }
  if (monthStart.slice(0, 7) === monthKeyOf(now)) return now;
  return new Date(
    new Date(`${nextMonthStart(monthStart)}T12:00:00Z`).getTime() - 86_400_000
  );
}

/** Which expenses the /expenses list loads: one month ("YYYY-MM-01"),
 *  or every pending row whatever its date. */
export type ExpenseScope = "all" | "pending" | `${number}-${number}-01`;

export function expenseInScope(expense: Expense, scope: ExpenseScope): boolean {
  if (scope === "all") return true;
  return scope === "pending"
    ? expense.status === "pending"
    : expense.expenseDate.slice(0, 7) === scope.slice(0, 7);
}

/** True when an ISO date string (YYYY-MM-DD…) is in the same calendar month as `now`. */
export function isSameMonth(isoDate: string, now: Date): boolean {
  return isoDate.slice(0, 7) === monthKeyOf(now);
}

/** This month's expenses that actually count toward totals (confirmed only). */
export function countableExpensesInMonth(
  expenses: Expense[],
  now: Date
): Expense[] {
  return expenses.filter(
    (e) => isSameMonth(e.expenseDate, now) && e.status === "confirmed" && !isInternalTransfer(e)
  );
}

export function totalExpenses(expenses: Expense[]): number {
  return expenses.filter(e => !isInternalTransfer(e)).reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100;
}

/**
 * The total shown above a filtered expense list. Under "all" only
 * confirmed rows count (the dashboard's rule); a single-status filter
 * totals that status, so the label can say which one it is.
 */
export function expenseListTotal(
  expenses: Expense[],
  statusFilter: ExpenseStatus | "all"
): { status: ExpenseStatus; total: number } {
  const status = statusFilter === "all" ? "confirmed" : statusFilter;
  return {
    status,
    // The ledger lists original money-out rows, including internal transfers.
    // Analytical reports use totalExpenses instead.
    total: expenses.filter((e) => e.status === status).reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100,
  };
}

export function totalIncomes(incomes: Income[]): number {
  return incomes.filter(i => !isInternalTransfer(i) && !isRefund(i)).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;
}

/** Spending per category, highest first. */
export function categoryTotals(
  expenses: Expense[], refunds: Income[] = []
): { category: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const e of expenses) {
    if (isInternalTransfer(e)) continue;
    const category = expenseCategory(e);
    totals.set(category, (totals.get(category) ?? 0) + Math.round(e.amount * 100));
  }
  for (const refund of refunds.filter(isRefund)) {
    const category = refund.analysis?.refundCategory ?? "อื่น ๆ";
    totals.set(category, (totals.get(category) ?? 0) - Math.round(refund.amount * 100));
  }
  return [...totals.entries()]
    .map(([category, total]) => ({ category, total: total / 100 }))
    .sort((a, b) => b.total - a.total);
}

export type UpcomingBill = RecurringBill & {
  nextDueDate: string;
  daysUntil: number;
};

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Bangkok calendar date "YYYY-MM-DD" for the given instant. */
export function toBangkokISODate(date: Date): string {
  return todayInBangkok(date);
}

/** ISO date of the LAST day of the Bangkok month the instant falls in. */
export function bangkokEndOfMonthISO(now: Date): string {
  const { year, monthIndex } = bkkParts(now);
  return `${year}-${pad2(monthIndex + 1)}-${pad2(daysInMonth(year, monthIndex))}`;
}

/** What the date math needs from a bill. frequency defaults to monthly. */
type BillSchedule = Pick<RecurringBill, "dueDay"> &
  Partial<Pick<RecurringBill, "frequency" | "dueMonth" | "lastPaidDueDate" | "paidPeriods" | "settledThrough" | "createdAt">>;

/** The bill's due date in a month; dueDay is clamped to the month length. */
function dueDateInMonth(year: number, monthIndex: number, dueDay: number): string {
  const month = new Date(Date.UTC(year, monthIndex, 1));
  const y = month.getUTCFullYear();
  const m = month.getUTCMonth();
  return `${y}-${pad2(m + 1)}-${pad2(Math.min(dueDay, daysInMonth(y, m)))}`;
}

function isPaid(bill: BillSchedule, dueISO: string): boolean {
  // No payment list (a database before migration 053, demo data): all that is known is the newest paid date.
  if (!bill.paidPeriods) return bill.lastPaidDueDate != null && dueISO <= bill.lastPaidDueDate;
  if (bill.settledThrough != null && dueISO <= bill.settledThrough) return true;
  return bill.paidPeriods.some((period) => period.from <= dueISO && dueISO <= period.to);
}

export function addDaysISO(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** 1 (Monday) … 7 (Sunday) for a YYYY-MM-DD date. */
function isoWeekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
}

/**
 * Every occurrence of the bill on/after fromISO, ascending, paid or not.
 * The one place that knows what dueDay / dueMonth mean per frequency.
 */
function* occurrencesFrom(bill: BillSchedule, fromISO: string): Generator<string> {
  const [year, month] = fromISO.split("-").map(Number);
  switch (bill.frequency ?? "monthly") {
    case "weekly": {
      let due = addDaysISO(fromISO, (bill.dueDay - isoWeekday(fromISO) + 7) % 7);
      for (;;) {
        yield due;
        due = addDaysISO(due, 7);
      }
    }
    case "yearly":
      for (let offset = 0; ; offset++) {
        const due = dueDateInMonth(year + offset, (bill.dueMonth ?? 1) - 1, bill.dueDay);
        if (due >= fromISO) yield due;
      }
    case "monthly":
      for (let offset = 0; ; offset++) {
        const due = dueDateInMonth(year, month - 1 + offset, bill.dueDay);
        if (due >= fromISO) yield due;
      }
  }
}

function occurrencesBetween(bill: BillSchedule, fromISO: string, toISO: string): string[] {
  const dates: string[] = [];
  for (const due of occurrencesFrom(bill, fromISO)) {
    if (due > toISO) break;
    dates.push(due);
  }
  return dates;
}

/** Every unpaid due date of the bill within [fromISO, toISO]. */
export function billDueDatesISO(bill: BillSchedule, fromISO: string, toISO: string): string[] {
  return occurrencesBetween(bill, fromISO, toISO).filter((due) => !isPaid(bill, due));
}

/** Every paid due date of the bill within [fromISO, toISO]. */
export function paidBillDueDatesISO(bill: BillSchedule, fromISO: string, toISO: string): string[] {
  return occurrencesBetween(bill, fromISO, toISO).filter((due) => isPaid(bill, due));
}

/** The calendar week (from Monday), month or year a due date belongs to. Same rule as bill_period in migration 053. */
function billPeriod(frequency: BillFrequency, dueISO: string): { from: string; to: string } {
  const [year, month] = dueISO.split("-").map(Number);
  switch (frequency) {
    case "weekly": {
      const monday = addDaysISO(dueISO, 1 - isoWeekday(dueISO));
      return { from: monday, to: addDaysISO(monday, 6) };
    }
    case "yearly":
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    case "monthly":
      return { from: `${year}-${pad2(month)}-01`, to: dueDateInMonth(year, month - 1, 31) };
  }
}

/** The bill after one more recorded payment, for a list already on screen. */
export function withBillPayment(bill: RecurringBill, dueDate: string, amount: number): RecurringBill {
  const lastPaidDueDate = bill.lastPaidDueDate && bill.lastPaidDueDate > dueDate ? bill.lastPaidDueDate : dueDate;
  if (!bill.paidPeriods) return { ...bill, lastPaidDueDate };
  return { ...bill, lastPaidDueDate, paidPeriods: [...bill.paidPeriods, { dueDate, ...billPeriod(bill.frequency, dueDate), amount }] };
}

/**
 * settledThrough to store when the schedule of `bill` is about to change. Without it, a new due day could fall
 * between the bill's creation and its first due date, and show as a debt that never existed.
 * A bill with no payments keeps following its new schedule from the day it was created.
 */
export function settledThroughForReschedule(bill: RecurringBill, today: string): string | null {
  const settled = bill.settledThrough ?? null;
  if (!bill.paidPeriods?.length) return settled;
  const firstDue = occurrencesFrom(bill, unpaidBillStartISO(bill, today)).next().value!;
  const beforeFirstDue = addDaysISO(billPeriod(bill.frequency, firstDue).from, -1);
  return settled && settled > beforeFirstDue ? settled : beforeFirstDue;
}

/** What the bill costs per month on average (weekly × 52/12, yearly / 12). */
export function billMonthlyEquivalent(
  bill: Pick<RecurringBill, "amount"> & Partial<Pick<RecurringBill, "frequency">>
): number {
  switch (bill.frequency ?? "monthly") {
    case "weekly":
      return Math.round(((bill.amount * 52) / 12) * 100) / 100;
    case "yearly":
      return Math.round((bill.amount / 12) * 100) / 100;
    case "monthly":
      return bill.amount;
  }
}

const EARLY_PAY_DAYS = 7;

/**
 * True once this payday's income has arrived, so the next payday is the one to wait for.
 * With an expected amount, the entries must add up to it. Without one, any salary entry is enough.
 */
export function paydayReceived(
  payday: string,
  expectedAmount: number | null,
  incomes: (Pick<Income, "incomeDate" | "amount"> & Partial<Pick<Income, "incomeType" | "analysis">>)[],
  asOf: string = toBangkokISODate(new Date())
): boolean {
  const received = receivedSalaryForPayday(payday, expectedAmount, incomes, asOf);
  return expectedAmount != null && expectedAmount > 0 ? received >= expectedAmount : received > 0;
}

const SALARY_CATEGORY = "เงินเดือน";
const FREELANCE_CATEGORY = "ฟรีแลนซ์";

/**
 * Income of one payday: entries dated within 7 days of it and not after `asOf`.
 * Freelance counts only toward an expected amount. Without one, a single small job would pass for the whole salary.
 * Other income never counts.
 */
export function receivedSalaryForPayday(
  payday: string,
  expectedAmount: number | null,
  incomes: (Pick<Income, "incomeDate" | "amount"> & Partial<Pick<Income, "incomeType" | "analysis">>)[],
  asOf: string,
): number {
  const earliest = addDaysISO(payday, -EARLY_PAY_DAYS);
  const latest = addDaysISO(payday, EARLY_PAY_DAYS);
  const hasExpectedAmount = expectedAmount != null && expectedAmount > 0;
  const salary = incomes.filter(income => {
    if (isInternalTransfer(income) || isRefund(income)) return false;
    if (income.incomeDate < earliest || income.incomeDate > latest || income.incomeDate > asOf) return false;
    const category = income.analysis?.category ?? income.incomeType;
    return category === SALARY_CATEGORY || (hasExpectedAmount && category === FREELANCE_CATEGORY);
  });
  return salary.reduce((sum, income) => sum + Math.round(income.amount * 100), 0) / 100;
}

/**
 * Next payday of a monthly income on `day` (clamped to the month length
 * like bill due days), on/after today. A payday already received (see
 * paydayReceived) is skipped, so a salary is never expected twice.
 */
export function nextPaydayISO(
  day: number,
  expectedAmount: number | null,
  incomes: (Pick<Income, "incomeDate" | "amount"> & Partial<Pick<Income, "incomeType" | "analysis">>)[],
  now: Date
): string {
  const { year, monthIndex } = bkkParts(now);
  const today = toBangkokISODate(now);
  for (let offset = 0; ; offset++) {
    const payday = dueDateInMonth(year, monthIndex + offset, day);
    if (payday >= today && !paydayReceived(payday, expectedAmount, incomes, today)) {
      return payday;
    }
  }
}

/** Oldest unpaid occurrence since creation, with no expiry for overdue bills. */
export function nextDueDateISO(bill: BillSchedule, now: Date): string {
  const today = toBangkokISODate(now);
  const from = unpaidBillStartISO(bill, today);
  for (const due of occurrencesFrom(bill, from)) {
    if (!isPaid(bill, due)) return due;
  }
  throw new Error("unreachable: occurrences never end");
}

/** Never silently drop an unpaid bill just because it is more than 30 days old. */
export function unpaidBillStartISO(bill: BillSchedule, today: string): string {
  const created = bill.createdAt ? toBangkokISODate(new Date(bill.createdAt)) : today;
  const settled = bill.paidPeriods ? bill.settledThrough : bill.lastPaidDueDate;
  const afterPaid = settled ? addDaysISO(settled, 1) : created;
  return created > afterPaid ? created : afterPaid;
}

export function daysBetweenISO(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO}T00:00:00Z`);
  const to = Date.parse(`${toISO}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

/** Active bills sorted by how soon they are due, limited to `limit`. */
export function upcomingBills(
  bills: RecurringBill[],
  now: Date,
  limit = 4
): UpcomingBill[] {
  const today = toBangkokISODate(now);
  return bills
    .filter((b) => b.isActive)
    .map((b) => {
      const nextDueDate = nextDueDateISO(b, now);
      return { ...b, nextDueDate, daysUntil: daysBetweenISO(today, nextDueDate) };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, limit);
}

/** Latest expenses first (ISO dates sort lexicographically). */
export function sortExpensesByDateDesc(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) =>
    b.expenseDate.localeCompare(a.expenseDate)
  );
}

/** Latest incomes first. */
export function sortIncomesByDateDesc(incomes: Income[]): Income[] {
  return [...incomes].sort((a, b) =>
    b.incomeDate.localeCompare(a.incomeDate)
  );
}

export type BudgetStatus = "ok" | "warning" | "over";

/** Usage at which a budget turns "warning". */
export const BUDGET_WARNING_PERCENT = 80;

/** Budget health from usage percent: under 80% ok, 80–100% warning, >100% over. */
export function getBudgetStatus(usagePercent: number): BudgetStatus {
  if (usagePercent > 100) return "over";
  if (usagePercent >= BUDGET_WARNING_PERCENT) return "warning";
  return "ok";
}

/* ============================================================
   Live chart series — derived from the current data instead of
   static mock datasets, so charts follow CRUD changes everywhere.
   ============================================================ */

export type MonthlyFinancePoint = {
  monthKey: string;
  monthLabel: string;
  income: number;
  expense: number;
};

function cycleMonthKeyForDate(isoDate: string, incomeDay: number | null): string {
  if (incomeDay == null || incomeDay <= 1) return isoDate.slice(0, 7);
  const { year, month } = currentPaydayCycle(isoDate, incomeDay);
  return `${year}-${pad2(month)}`;
}

function resolveCycleRange(now: Date, incomeDay: number | null, monthStart?: string) {
  if (monthStart) {
    return getPaydayCycleRange(
      Number(monthStart.slice(0, 4)),
      Number(monthStart.slice(5, 7)),
      incomeDay
    );
  }
  const { year, month } = currentPaydayCycle(toBangkokISODate(now), incomeDay);
  return getPaydayCycleRange(year, month, incomeDay);
}

/** Income vs confirmed-expense totals per payday cycle (or calendar month when incomeDay is null), oldest first. */
export function monthlySeries(
  incomes: Income[],
  expenses: Expense[],
  incomeDay: number | null = null
): MonthlyFinancePoint[] {
  const months = new Map<string, { income: number; expense: number }>();
  const add = (key: string, income: number, expense: number) => {
    const month = months.get(key) ?? { income: 0, expense: 0 };
    month.income += income;
    month.expense += expense;
    months.set(key, month);
  };
  for (const income of incomes) {
    if (isInternalTransfer(income)) continue;
    const effectiveDate = isRefund(income)
      ? income.incomeDate
      : effectiveCycleDateForIncome(income, incomeDay);
    const key = cycleMonthKeyForDate(effectiveDate, incomeDay);
    if (isRefund(income)) add(key, 0, -income.amount);
    else add(key, income.amount, 0);
  }
  for (const expense of expenses) {
    if (expense.status === "confirmed" && !isInternalTransfer(expense)) {
      add(cycleMonthKeyForDate(expense.expenseDate, incomeDay), 0, expense.amount);
    }
  }
  // A month with no rows is still a month: fill the gaps between the first and last month with
  // zeros, or the chart jumps from ส.ค. straight to พ.ย. and hides that nothing was recorded.
  const keys = [...months.keys()].sort();
  if (keys.length > 1) {
    const [lastYear, lastMonth] = keys[keys.length - 1].split("-").map(Number);
    let [year, month] = keys[0].split("-").map(Number);
    while (year < lastYear || (year === lastYear && month < lastMonth)) {
      month += 1;
      if (month > 12) { month = 1; year += 1; }
      const key = `${year}-${String(month).padStart(2, "0")}`;
      if (!months.has(key)) months.set(key, { income: 0, expense: 0 });
    }
  }
  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, totals]) => ({
      monthKey,
      monthLabel: formatMonthLabel(monthKey),
      ...totals,
    }));
}

export type DailyExpensePoint = {
  day: number;
  /** ISO date (YYYY-MM-DD) */
  date: string;
  amount: number;
};

/** Confirmed expenses per day of the current payday cycle (or calendar month when incomeDay is null), up to `now`. */
export function dailyExpenseSeries(
  expenses: Expense[],
  now: Date,
  incomeDay: number | null = null,
  monthStart?: string
): DailyExpensePoint[] {
  if (incomeDay != null && incomeDay > 1) {
    const range = resolveCycleRange(now, incomeDay, monthStart);
    const through = toBangkokISODate(now);
    const byDate = new Map<string, number>();
    for (const expense of expenses) {
      if (
        expense.status === "confirmed" &&
        !isInternalTransfer(expense) &&
        isDateInCycle(expense.expenseDate, range) &&
        expense.expenseDate <= through
      ) {
        byDate.set(expense.expenseDate, (byDate.get(expense.expenseDate) ?? 0) + expense.amount);
      }
    }
    return cycleDays(range)
      .filter((date) => date <= through)
      .map((date) => ({
        day: Number(date.slice(8, 10)),
        date,
        amount: byDate.get(date) ?? 0,
      }));
  }
  const byDay = new Map<number, number>();
  for (const expense of countableExpensesInMonth(expenses, now)) {
    const day = Number(expense.expenseDate.slice(8, 10));
    byDay.set(day, (byDay.get(day) ?? 0) + expense.amount);
  }
  const series: DailyExpensePoint[] = [];
  const todayDay = bkkParts(now).day;
  for (let day = 1; day <= todayDay; day++) {
    series.push({
      day,
      date: `${monthKeyOf(now)}-${pad2(day)}`,
      amount: byDay.get(day) ?? 0,
    });
  }
  return series;
}

export type CashFlowPoint = {
  /** ISO date (YYYY-MM-DD) of a day with activity. */
  date: string;
  dayLabel: string;
  startBalance: number;
  income: number;
  expense: number;
  /** Net money moved between the user's own accounts that day (one account's view only; 0 otherwise). */
  transfer: number;
  endBalance: number;
};

/**
 * Opening balance that makes a cash flow walk with these same entries end on `closingBalance`. Going back from the end
 * keeps the last point equal to the account's real balance even when its opening balance or first statement is dated
 * inside the period.
 */
export function openingBalanceBefore(
  closingBalance: number,
  incomes: Income[],
  expenses: Expense[],
  now: Date,
  transfers: { date: string; amount: number }[] = [],
  incomeDay: number | null = null,
  monthStart?: string
): number {
  const moved = cashFlowSeries(0, incomes, expenses, now, transfers, incomeDay, monthStart).at(-1)?.endBalance ?? 0;
  return Math.round((closingBalance - moved) * 100) / 100;
}

/** This month's recorded net flow: incomes minus confirmed expenses. */
function monthNetFlow(incomes: Income[], expenses: Expense[], monthKey: string): number {
  return (
    incomes.filter(i => !isInternalTransfer(i) && i.incomeDate.slice(0, 7) === monthKey).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100 -
    totalExpenses(
      expenses.filter(
        (e) => e.status === "confirmed" && e.expenseDate.slice(0, 7) === monthKey
      )
    )
  );
}

/**
 * Balance at the start of `now`'s payday cycle (or calendar month when incomeDay is null):
 * the live balance (safe-to-spend) with this period's recorded flow backed out, so the cash flow walk
 * ends on the live balance.
 */
export function monthOpeningBalance(
  liveBalance: number,
  incomes: Income[],
  expenses: Expense[],
  now: Date,
  incomeDay: number | null = null,
  monthStart?: string
): number {
  const through = toBangkokISODate(now);
  if (incomeDay != null && incomeDay > 1) {
    const range = resolveCycleRange(now, incomeDay, monthStart);
    const inPeriod = (date: string) => isDateInCycle(date, range) && date <= through;
    const netIn = incomes.filter(i => !isInternalTransfer(i) && inPeriod(i.incomeDate)).reduce((sum, i) => sum + Math.round(i.amount * 100), 0) / 100;
    const netOut = totalExpenses(expenses.filter(e => e.status === "confirmed" && inPeriod(e.expenseDate)));
    return liveBalance - (netIn - netOut);
  }
  return liveBalance - monthNetFlow(incomes.filter(i => i.incomeDate <= through), expenses.filter(e => e.expenseDate <= through), monthKeyOf(now));
}

/**
 * End-of-day balance walk over the current payday cycle (or calendar month when incomeDay is null),
 * starting from `openingBalance`. Only days with income, confirmed expenses or transfers appear.
 *
 * `transfers` is for a single account's view: signed amounts (in positive, out negative). They move that account's
 * balance without being income or expense, so without them the last point would not match the account's real balance.
 */
export function cashFlowSeries(
  openingBalance: number,
  incomes: Income[],
  expenses: Expense[],
  now: Date,
  transfers: { date: string; amount: number }[] = [],
  incomeDay: number | null = null,
  monthStart?: string
): CashFlowPoint[] {
  const through = toBangkokISODate(now);
  const range = incomeDay != null && incomeDay > 1 ? resolveCycleRange(now, incomeDay, monthStart) : null;
  const monthKey = monthKeyOf(now);
  const inPeriod = (date: string) => (range ? isDateInCycle(date, range) : date.slice(0, 7) === monthKey) && date <= through;
  let balance = openingBalance;

  const events = new Map<
    string,
    { date: string; income: number; expense: number; transfer: number }
  >();
  const addEvent = (date: string, income: number, expense: number, transfer = 0) => {
    const event = events.get(date) ?? { date, income: 0, expense: 0, transfer: 0 };
    event.income += income;
    event.expense += expense;
    event.transfer += transfer;
    events.set(date, event);
  };
  for (const transfer of transfers) {
    if (inPeriod(transfer.date)) addEvent(transfer.date, 0, 0, transfer.amount);
  }
  for (const income of incomes) {
    if (!isInternalTransfer(income) && inPeriod(income.incomeDate)) {
      addEvent(income.incomeDate, income.amount, 0);
    }
  }
  for (const expense of expenses) {
    if (
      expense.status === "confirmed" &&
      !isInternalTransfer(expense) &&
      inPeriod(expense.expenseDate)
    ) {
      addEvent(expense.expenseDate, 0, expense.amount);
    }
  }

  return [...events.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((event) => {
      const startBalance = balance;
      balance += event.income - event.expense + event.transfer;
      return {
        date: event.date,
        dayLabel: formatDayMonth(event.date),
        startBalance,
        income: event.income,
        expense: event.expense,
        transfer: event.transfer,
        endBalance: balance,
      };
    });
}
