import { addDaysISO, billDueDatesISO, getBudgetStatus, nextDueDateISO, toBangkokISODate, unpaidBillStartISO } from "@/lib/finance-calc";
import { unpaidInstallments, type InstallmentState, type UnpaidInstallment } from "@/lib/installments";
import type { BudgetSummary, RecurringBill } from "@/types/finance";

export type PlannedPayment = { id: string; name: string; dueDate: string; amount: number };
export const paymentTotal = (rows: PlannedPayment[]) => rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;

/** Count all unpaid occurrences, including arrears from earlier months. */
export function planPayments(bills: RecurringBill[], installments: InstallmentState, now: Date) {
  return planPaymentsFromTerms(bills, unpaidInstallments(installments), now);
}

/** Same as planPayments, for callers that already hold the unpaid installment terms (the dashboard). */
export function planPaymentsFromTerms(bills: RecurringBill[], unpaidTerms: UnpaidInstallment[], now: Date) {
  const today = toBangkokISODate(now);
  const through = addDaysISO(today, 14);
  const billRows = bills.filter(bill => bill.isActive).flatMap(bill => {
    const dates = billDueDatesISO(bill, unpaidBillStartISO(bill, today), through);
    if (!dates.length) dates.push(nextDueDateISO(bill, now));
    return dates.map(dueDate => ({ id: `${bill.id}:${dueDate}`, name: bill.name, dueDate, amount: bill.amount }));
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name, "th"));
  const terms = unpaidTerms.map(term => ({ ...term, id: `${term.planId}:${term.dueDate}` }));
  const all = [...billRows, ...terms];
  return { today, through, bills: billRows, installments: terms,
    overdue: all.filter(row => row.dueDate < today),
    soon: all.filter(row => row.dueDate >= today && row.dueDate <= through) };
}

export function budgetsAtRisk(summaries: BudgetSummary[]) {
  return summaries.filter(row => getBudgetStatus(row.percentageUsed) !== "ok")
    .sort((a, b) => b.percentageUsed - a.percentageUsed || a.category.localeCompare(b.category, "th"));
}
