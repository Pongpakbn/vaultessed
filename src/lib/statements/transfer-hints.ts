import type { AccountKind } from "@/types/finance";

/**
 * Wording in a statement line that marks it as money moving between the user's own accounts, so a
 * transaction can be suggested as a transfer even when the other leg was not imported (a card payment
 * made before the card statement is imported, a wallet top-up, a cash withdrawal).
 *
 * Patterns here must come from real statement lines: the wording differs between banks and changes over
 * time, and a wrong pattern would suggest transfers that are not. A line that matches only ever becomes
 * a suggestion the user confirms. The list starts empty; add a bank's patterns together with a test that
 * uses lines copied from a real statement (names and account numbers removed).
 */
export type TransferHintKind = "own_transfer" | "card_payment" | "wallet_topup" | "cash_withdrawal";
export type TransferHint = { kind: TransferHintKind; direction: "expense" | "income"; pattern: RegExp };

export const TRANSFER_HINTS: readonly TransferHint[] = [];

/** The kind of account a hint usually points at, or null when it cannot say (a plain transfer). */
export const HINT_COUNTERPART_KIND: Record<TransferHintKind, AccountKind | null> = {
  own_transfer: null,
  card_payment: "credit_card",
  wallet_topup: "ewallet",
  cash_withdrawal: "cash",
};

export function matchTransferHint(text: string, direction: "expense" | "income", hints: readonly TransferHint[] = TRANSFER_HINTS): TransferHintKind | null {
  const normalized = text.replace(/\s+/g, " ").trim();
  return hints.find(hint => hint.direction === direction && hint.pattern.test(normalized))?.kind ?? null;
}
