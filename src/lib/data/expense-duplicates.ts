import { api, toApiError } from "@/lib/api-client";
import type { Expense, ExpenseInput } from "@/types/finance";

/** Date and satang match is only a warning; the user decides whether both are real. */
export async function findExpenseDuplicates(input: Pick<ExpenseInput, "amount" | "expenseDate">, excludeId?: string): Promise<Expense[]> {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)) throw new Error("Check the amount and date before looking for duplicates");
  const res = await api.expenses.duplicates.$get({ query: { amount: String(input.amount), date: input.expenseDate, ...(excludeId ? { excludeId } : {}) } });
  if (!res.ok) {
    const error = await toApiError(res);
    throw new Error(error.status === 401 ? "Please sign in before checking for duplicates" : error.message);
  }
  return (await res.json()) as unknown as Expense[];
}
