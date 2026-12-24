import { bangkokEndOfMonthISO, billDueDatesISO, billMonthlyEquivalent, nextDueDateISO, paidBillDueDatesISO, toBangkokISODate, unpaidBillStartISO } from "./finance-calc";
import { formatDate } from "./format";
import { formatCycleRangeLabel } from "./payday-cycle";
import type { RecurringBill } from "@/types/finance";

/** Bangkok today, and the first and last day of its calendar month. */
function calendarMonth(now: Date) {
  const today = toBangkokISODate(now);
  return { today, start: today.slice(0, 7) + "-01", end: bangkokEndOfMonthISO(now) };
}

/** The due dates behind `unpaidThisMonth` and `paidThisMonth`. Bills go by calendar month, not by payday cycle, so the page says which days it means. */
export function billMonthRangeLabels(now: Date): { unpaid: string; paid: string } {
  const { today, start, end } = calendarMonth(now);
  return {
    unpaid: today === end ? formatDate(end) : formatCycleRangeLabel({ start: today, end }),
    paid: formatCycleRangeLabel({ start, end }),
  };
}

/** Totals of the bills page. Each unpaid date counts once: past due is `overdue`, today to the end of the month is `unpaidThisMonth`. */
export function summarizeBills(bills: RecurringBill[], now: Date) {
  const { today, start, end } = calendarMonth(now);
  let averageMonthly = 0;
  let overdue = 0;
  let unpaidThisMonth = 0;
  let paidThisMonth = 0;
  for (const bill of bills.filter(bill => bill.isActive)) {
    averageMonthly += billMonthlyEquivalent(bill);
    // This month's paid dues (never before the bill existed).
    const created = bill.createdAt ? toBangkokISODate(new Date(bill.createdAt)) : today;
    const paidFrom = created > start ? created : start;
    paidThisMonth += paidBillDueDatesISO(bill, paidFrom, end).length * bill.amount;
    for (const due of billDueDatesISO(bill, unpaidBillStartISO(bill, today), end)) {
      if (due < today) overdue += bill.amount;
      else unpaidThisMonth += bill.amount;
    }
  }
  return { averageMonthly, overdue, unpaidThisMonth, paidThisMonth };
}

export function sortBillsByUrgency(bills: RecurringBill[], now: Date): RecurringBill[] {
  return [...bills].sort((a, b) => Number(b.isActive) - Number(a.isActive)
    || nextDueDateISO(a, now).localeCompare(nextDueDateISO(b, now))
    || a.name.localeCompare(b.name, "th"));
}
