// Payday cycle: the financial "month" that starts on the day salary arrives (Settings > incomeDay).
// Pure TypeScript (no React, no I/O). Dates are built in UTC so the host timezone never shifts them.
//
// Rule: the cycle is NAMED after the month it closes in. With incomeDay = 25, "December 2026" is
// 25 Nov 2026 - 24 Dec 2026. With incomeDay null or 1 it is the calendar month, 1 - 31.

import { formatMonthLabel, SHORT_MONTHS } from "@/lib/format";
import { incomeCategory, isInternalTransfer, isRefund } from "@/lib/transaction-analysis";
import type { Income } from "@/types/finance";

type CycleIncome = Pick<Income, "incomeDate" | "incomeType" | "analysis">;

export type PaydayCycleRange = {
  /** YYYY-MM-DD, first day of the cycle (inclusive). */
  start: string;
  /** YYYY-MM-DD, last day of the cycle (inclusive). */
  end: string;
};

const DAY_MS = 86_400_000;

const isoOf = (date: Date) => date.toISOString().slice(0, 10);
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** True when the setting means "calendar month" (not set, or the 1st). */
const usesCalendarMonth = (incomeDay: number | null | undefined) => incomeDay == null || incomeDay <= 1;

/**
 * The payday of a month, clamped to its last day (31 in February is the 28th or 29th).
 * Both ends of a cycle use this same clamp, so consecutive cycles always touch without a gap or overlap.
 */
function paydayOf(year: number, month: number, incomeDay: number): Date {
  const day = Math.min(Math.floor(incomeDay), daysInMonth(year, month));
  return new Date(Date.UTC(year, month - 1, day));
}

/** `month` is 1-12 and may overflow (0 = December of the year before, 13 = January of the next). */
function normalizedMonth(year: number, month: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

export function getPaydayCycleRange(year: number, month: number, incomeDay: number | null | undefined): PaydayCycleRange {
  if (incomeDay == null || usesCalendarMonth(incomeDay)) {
    return { start: isoOf(new Date(Date.UTC(year, month - 1, 1))), end: isoOf(new Date(Date.UTC(year, month, 0))) };
  }
  const previous = normalizedMonth(year, month - 1);
  const start = paydayOf(previous.year, previous.month, incomeDay);
  const nextPayday = paydayOf(year, month, incomeDay);
  return { start: isoOf(start), end: isoOf(new Date(nextPayday.getTime() - DAY_MS)) };
}

/** The year and month (1-12) of the cycle that contains `todayISO`. */
export function currentPaydayCycle(todayISO: string, incomeDay: number | null | undefined): { year: number; month: number } {
  const year = Number(todayISO.slice(0, 4));
  const month = Number(todayISO.slice(5, 7));
  if (usesCalendarMonth(incomeDay)) return { year, month };
  // After this month's cycle has closed (on the day before payday), today belongs to the next month's cycle.
  return todayISO > getPaydayCycleRange(year, month, incomeDay).end ? normalizedMonth(year, month + 1) : { year, month };
}

export function isDateInCycle(isoDate: string, range: PaydayCycleRange): boolean {
  return isoDate >= range.start && isoDate <= range.end;
}

/** Every day of the cycle, oldest first. */
export function cycleDays(range: PaydayCycleRange): string[] {
  const days: string[] = [];
  const last = Date.parse(`${range.end}T00:00:00Z`);
  for (let time = Date.parse(`${range.start}T00:00:00Z`); time <= last; time += DAY_MS) days.push(isoOf(new Date(time)));
  return days;
}

/** "YYYY-MM-01" of the cycle that contains `todayISO`: the month the dashboard, budgets and reports open on. */
export function currentCycleMonthStart(todayISO: string, incomeDay: number | null | undefined): string {
  const { year, month } = currentPaydayCycle(todayISO, incomeDay);
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

/** "YYYY-MM-01" of the newest cycle that holds any of these dates (YYYY-MM-DD), or null when there are none. */
export function newestMonthWithRows(isoDates: string[], incomeDay: number | null | undefined): string | null {
  const latest = [...isoDates].sort().at(-1);
  return latest ? currentCycleMonthStart(latest, incomeDay) : null;
}

/**
 * The month to open instead of an empty current one: the newest with a row, or "all" when `months` (the filter's choices)
 * does not offer it. Null when there is nothing better to show: no rows anywhere, or the newest are in the current month.
 */
export function monthToOpen(isoDates: string[], currentMonth: string, months: string[], incomeDay: number | null | undefined): string | null {
  const newest = newestMonthWithRows(isoDates, incomeDay);
  if (!newest || newest === currentMonth) return null;
  return months.includes(newest) ? newest : "all";
}

const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))} ${SHORT_MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/** "25 Nov – 24 Dec 2026"; the first year is shown too when the cycle crosses a year end. */
export function formatCycleRangeLabel(range: PaydayCycleRange): string {
  const startYear = range.start.slice(0, 4);
  const endYear = range.end.slice(0, 4);
  const startLabel = startYear === endYear ? dayMonth(range.start) : `${dayMonth(range.start)} ${startYear}`;
  return `${startLabel} – ${dayMonth(range.end)} ${endYear}`;
}

/** What a report covers: the dates of a payday cycle ("Dec 2026" would read as 1 – 31 Dec), or the month's name when the cycle is a calendar month. */
export function cyclePeriodLabel(range: PaydayCycleRange): string {
  // Only a calendar month starts on the 1st: a payday on the 1st uses calendar months too.
  return range.start.endsWith("-01") ? formatMonthLabel(range.start.slice(0, 7)) : formatCycleRangeLabel(range);
}

/**
 * Effective cycle date for an income row: when a monthly salary ("เงินเดือน") arrives 1–5 days early
 * before a clamped payday (e.g. Dec 23 when incomeDay = 25 due to a Thai weekend/holiday, or Dec 31 when incomeDay = 3),
 * attribute it to the upcoming cycle starting on `incomeDay` instead of doubling the prior cycle.
 * Refunds and transfers between own accounts are not salary, so they keep their own date.
 *
 * Use it for cycle totals only. Balances move on the day the money arrived, so cash flow uses incomeDate.
 */
export function effectiveCycleDateForIncome(
  income: CycleIncome,
  incomeDay: number | null | undefined,
): string {
  if (usesCalendarMonth(incomeDay) || isRefund(income) || isInternalTransfer(income)) return income.incomeDate;
  if (incomeCategory(income) !== "เงินเดือน") return income.incomeDate;
  const year = Number(income.incomeDate.slice(0, 4));
  const month = Number(income.incomeDate.slice(5, 7));
  // Next month's payday too: one on the 2nd to 5th can be paid early at the end of the month before.
  const nextMonth = normalizedMonth(year, month + 1);
  const paydays = [paydayOf(year, month, incomeDay!), paydayOf(nextMonth.year, nextMonth.month, incomeDay!)].map(isoOf);
  const isPaidEarlyFor = (payday: string) => {
    const diffDays = Math.round((Date.parse(`${payday}T00:00:00Z`) - Date.parse(`${income.incomeDate}T00:00:00Z`)) / DAY_MS);
    return diffDays >= 1 && diffDays <= 5;
  };
  return paydays.find(isPaidEarlyFor) ?? income.incomeDate;
}

/** True when the income counts in this cycle: by its own date, or by the payday an early salary was paid for. */
export function isIncomeInCycle(income: CycleIncome, range: PaydayCycleRange, incomeDay: number | null | undefined): boolean {
  return isDateInCycle(effectiveCycleDateForIncome(income, incomeDay), range);
}

/** "Counted in 25 Dec 2026 – 24 Jan 2027" for a salary paid early, or null when the income counts where its date is. */
export function otherCycleNote(income: CycleIncome, incomeDay: number | null | undefined): string | null {
  const cycleDate = effectiveCycleDateForIncome(income, incomeDay);
  if (cycleDate === income.incomeDate) return null;
  const { year, month } = currentPaydayCycle(cycleDate, incomeDay);
  return `Counted in ${formatCycleRangeLabel(getPaydayCycleRange(year, month, incomeDay))}`;
}
