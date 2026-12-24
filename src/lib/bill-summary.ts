import { billDueDatesISO, billMonthlyEquivalent, nextDueDateISO, paidBillDueDatesISO, toBangkokISODate, unpaidBillStartISO } from "./finance-calc";
import type { RecurringBill } from "@/types/finance";

/** Totals of the bills page. Each unpaid date counts once: past due is `overdue`, today to the end of the month is `unpaidThisMonth`. */
export function summarizeBills(bills: RecurringBill[], now: Date) {
  const today = toBangkokISODate(now);
  const start = today.slice(0, 7) + "-01";
  const [year, month] = today.split("-").map(Number);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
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
