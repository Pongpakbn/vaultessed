import type { Expense } from "@/types/finance";

/**
 * Expenses already on screen with the same date and amount as the one being typed. Only a warning: two coffees for
 * the same price on one day are normal, so the form lets the user save anyway. Cancelled rows and the row being
 * edited are not counted. Rows outside `known` (another month) are not seen, which is fine for a same-day check.
 */
export function findLikelyDuplicates(known: Expense[], entry: { amount: number; expenseDate: string }, editingId?: string): Expense[] {
  if (!Number.isFinite(entry.amount) || entry.amount <= 0) return [];
  return known.filter(row => row.id !== editingId && row.status !== "cancelled" && row.expenseDate === entry.expenseDate && Math.round(row.amount * 100) === Math.round(entry.amount * 100));
}
