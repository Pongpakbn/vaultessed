// Postback data embedded in the LINE quick-reply buttons — the LINE
// counterpart of the Discord button customId. Format:
//   expense:<action>:<expenseId>
// e.g. "expense:confirm:22222222-2222-2222-2222-222222222222".
//
// Nothing in the data is ever trusted: every action re-resolves the
// dashboard user from the event's LINE identity and re-checks
// ownership + status inside the pending-expense core. The expense id
// is uuid-shape-checked before any database roundtrip.

import { isRealIsoDate } from "@/lib/dates";

export const POSTBACK_PREFIX = "expense";

export type PostbackAction = "confirm" | "cancel" | "edit";

/** Builds the postback data string for a review button. */
export function buildPostbackData(
  action: PostbackAction,
  expenseId: string
): string {
  return `${POSTBACK_PREFIX}:${action}:${expenseId}`;
}

/** Parses postback data — null when foreign or malformed. */
export function parsePostbackData(
  data: string | null | undefined
): { action: PostbackAction; expenseId: string } | null {
  const parts = data?.split(":") ?? [];
  if (parts.length !== 3 || parts[0] !== POSTBACK_PREFIX) return null;
  const action = parts[1];
  if (action !== "confirm" && action !== "cancel" && action !== "edit") {
    return null;
  }
  return { action, expenseId: parts[2] };
}

// Bill payments: "bill:pay:<billId>:<YYYY-MM-DD>" — the occurrence's
// due date travels with the button so a tap on last month's reminder
// pays that month, and paying it twice is refused by the database.

export const BILL_POSTBACK_PREFIX = "bill";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildBillPayPostbackData(billId: string, dueDate: string): string {
  return `${BILL_POSTBACK_PREFIX}:pay:${billId}:${dueDate}`;
}

/** Parses a bill-pay postback — null when foreign or malformed. */
export function parseBillPayPostbackData(
  data: string | null | undefined
): { billId: string; dueDate: string } | null {
  const parts = data?.split(":") ?? [];
  if (parts.length !== 4 || parts[0] !== BILL_POSTBACK_PREFIX || parts[1] !== "pay") {
    return null;
  }
  const [, , billId, dueDate] = parts;
  if (!UUID.test(billId) || !isRealIsoDate(dueDate)) return null;
  return { billId, dueDate };
}
