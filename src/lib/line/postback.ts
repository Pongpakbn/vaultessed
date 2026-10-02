// Postback data embedded in the LINE quick-reply buttons — the LINE
// counterpart of the Discord button customId. Format:
//   expense:<action>:<expenseId>
// e.g. "expense:confirm:22222222-2222-2222-2222-222222222222".
//
// Nothing in the data is ever trusted: every action re-resolves the
// dashboard user from the event's LINE identity and re-checks
// ownership + status inside the pending-expense core. The expense id
// is uuid-shape-checked before any database roundtrip.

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
