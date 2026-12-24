import type { Expense, RecurringBill } from "@/types/finance";

export type BillPaymentKind = "existing" | "new";

const MATCH_DAYS = 7;
const DAY_MS = 86_400_000;

/** An expense with exactly the bill's amount within a week of the due date is almost always this payment. */
export function findBillPaymentMatch<T extends Pick<Expense, "amount" | "expenseDate">>(expenses: T[], bill: Pick<RecurringBill, "amount">, dueDate: string): T | undefined {
  return expenses.find(expense => expense.amount === bill.amount && Math.abs(Date.parse(expense.expenseDate) - Date.parse(dueDate)) <= MATCH_DAYS * DAY_MS);
}

/** The option the payment dialog opens on, before the user picks one. `expenses` is null until they have loaded. */
export function defaultBillPaymentKind(bill: Pick<RecurringBill, "amount" | "cardAccountId">, dueDate: string, expenses: Pick<Expense, "amount" | "expenseDate">[] | null): BillPaymentKind {
  // A card bill is paid by a transfer into the card; the server refuses a new expense for it.
  if (bill.cardAccountId || !expenses) return "existing";
  return findBillPaymentMatch(expenses, bill, dueDate) ? "existing" : "new";
}
