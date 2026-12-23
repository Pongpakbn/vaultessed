import { daysBetweenISO, nextDueDateISO, toBangkokISODate } from "@/lib/finance-calc";
import { formatBillSchedule, formatCategory, formatCurrency } from "@/lib/format";
import { billDueTone } from "@/lib/status-tone";
import type { RecurringBill } from "@/types/finance";

export type BillStatusFilter = "all" | "active" | "paused";
export type BillDueState = "overdue" | "soon" | "later";
export type BillSortColumn = "name" | "amount" | "due" | "category" | "status";

export const BILL_DUE_STATE_LABEL: Record<BillDueState, string> = {
  overdue: "Past target date",
  soon: "Due soon",
  later: "Not due yet",
};

/** Where the bill's next unpaid date stands, by the same limits as the due pill in the table. Null for a paused bill: nothing is due. */
export function billDueState(bill: RecurringBill, now: Date): BillDueState | null {
  if (!bill.isActive) return null;
  const tone = billDueTone(daysBetweenISO(toBangkokISODate(now), nextDueDateISO(bill, now)));
  if (tone === "danger") return "overdue";
  return tone === "warning" ? "soon" : "later";
}

/** `amount` is the bill's amount as text, since it comes from the URL and a dropdown. */
export type BillFilterValues = { search: string; name: string; amount: string; category: string; due: string; status: BillStatusFilter };

/** The search reads every text the row shows: name, category, schedule and amount. */
export function billMatchesFilters(bill: RecurringBill, { search, name, amount, category, due, status }: BillFilterValues, now: Date): boolean {
  if (status !== "all" && bill.isActive !== (status === "active")) return false;
  if (name !== "all" && bill.name !== name) return false;
  if (amount !== "all" && String(bill.amount) !== amount) return false;
  if (category !== "all" && bill.category !== category) return false;
  if (due !== "all" && billDueState(bill, now) !== due) return false;
  const query = search.trim().toLowerCase();
  if (!query) return true;
  return [bill.name, formatCategory(bill.category), formatBillSchedule(bill), formatCurrency(bill.amount), String(bill.amount)]
    .some(text => text.toLowerCase().includes(query));
}

/** Sort value of each column. Paused bills have no due date, so they go after every dated one. */
export function billSortValues(now: Date): Record<BillSortColumn, (bill: RecurringBill) => string | number> {
  return {
    name: bill => bill.name,
    amount: bill => bill.amount,
    due: bill => bill.isActive ? nextDueDateISO(bill, now) : "9999-12-31",
    category: bill => formatCategory(bill.category),
    status: bill => bill.isActive ? 0 : 1,
  };
}
