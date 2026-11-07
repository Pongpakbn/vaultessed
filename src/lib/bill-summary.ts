import { billDueDatesISO, billMonthlyEquivalent, nextDueDateISO, toBangkokISODate, unpaidBillStartISO } from "./finance-calc";
import type { RecurringBill } from "@/types/finance";

export function summarizeBills(bills: RecurringBill[], now: Date) {
  const today = toBangkokISODate(now);
  const start = today.slice(0, 7) + "-01";
  const [year, month] = today.split("-").map(Number);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  let averageMonthly = 0;
  let overdueBeforeMonth = 0;
  let unpaidThisMonth = 0;
  for (const bill of bills.filter(bill => bill.isActive)) {
    averageMonthly += billMonthlyEquivalent(bill);
    for (const due of billDueDatesISO(bill, unpaidBillStartISO(bill, today), end)) {
      if (due < start) overdueBeforeMonth += bill.amount;
      else unpaidThisMonth += bill.amount;
    }
  }
  return { averageMonthly, overdueBeforeMonth, unpaidThisMonth };
}

export function sortBillsByUrgency(bills: RecurringBill[], now: Date): RecurringBill[] {
  return [...bills].sort((a, b) => Number(b.isActive) - Number(a.isActive)
    || nextDueDateISO(a, now).localeCompare(nextDueDateISO(b, now))
    || a.name.localeCompare(b.name, "th"));
}
