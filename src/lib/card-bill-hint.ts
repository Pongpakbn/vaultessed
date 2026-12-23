import type { RecurringBill } from "@/types/finance";

/** Bills that look like a credit-card payment ("บัตร" or "credit card" in the name) but are not linked to a card. */
export const unlinkedCardBills = (bills: Pick<RecurringBill, "id" | "name" | "category" | "isActive" | "cardAccountId">[]) =>
  bills.filter(bill => bill.isActive && !bill.cardAccountId && /บัตร|credit card/i.test(`${bill.name} ${bill.category}`));
