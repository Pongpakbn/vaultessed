// Parsers for LINE text messages — syntax only. These turn a chat
// message into raw fields; every business rule (amount ceiling,
// allowed categories, lengths, date sanity) lives in the shared
// expense-input / pending-expense cores and is enforced there, once.
//
// Supported syntax (amounts may use commas: "1,200.50"):
//   /expense <amount> <category> [merchant...]
//   <category> <amount> [merchant...]
//   /edit <expenseId> <amount> <category> [merchant...]

import { looksLikeExpenseId } from "@/lib/data/pending-expense-core";

/** Parsed expense fields, before validation. */
export type ParsedExpenseMessage = {
  amount: number;
  category: string;
  merchant: string | null;
};

/** Parsed /edit fields, before validation. */
export type ParsedEditMessage = ParsedExpenseMessage & {
  expenseId: string;
};

/** "120" | "1,200.50" → positive finite number, or null. */
export function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function merchantFrom(tokens: string[]): string | null {
  const merchant = tokens.join(" ").trim();
  return merchant ? merchant : null;
}

/**
 * Parses an expense text message in either supported form. Returns
 * null when the syntax does not match — the caller then replies with
 * usage help.
 */
export function parseExpenseText(
  text: string
): ParsedExpenseMessage | null {
  const tokens = text.trim().split(/\s+/);
  if (tokens.length < 2 || !tokens[0]) return null;

  // "/expense 120 อาหาร ร้านกาแฟ"
  if (tokens[0].toLowerCase() === "/expense") {
    const amount = parseAmount(tokens[1] ?? "");
    if (amount == null || !tokens[2]) return null;
    return {
      amount,
      category: tokens[2],
      merchant: merchantFrom(tokens.slice(3)),
    };
  }

  // "อาหาร 120 [ร้านกาแฟ]"
  const amount = parseAmount(tokens[1] ?? "");
  if (amount == null) return null;
  return {
    amount,
    category: tokens[0],
    merchant: merchantFrom(tokens.slice(2)),
  };
}

/**
 * Parses a /edit message: "/edit <expenseId> <amount> <category>
 * [merchant...]". The expense id must look like a uuid — anything
 * else is an immediate null (usage reply), no database roundtrip.
 */
export function parseEditText(text: string): ParsedEditMessage | null {
  const tokens = text.trim().split(/\s+/);
  if (tokens[0]?.toLowerCase() !== "/edit") return null;

  const expenseId = tokens[1] ?? "";
  const amount = parseAmount(tokens[2] ?? "");
  const category = tokens[3];
  if (!looksLikeExpenseId(expenseId) || amount == null || !category) {
    return null;
  }
  return {
    expenseId,
    amount,
    category,
    merchant: merchantFrom(tokens.slice(4)),
  };
}
