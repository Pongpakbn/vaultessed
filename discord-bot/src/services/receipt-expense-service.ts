// createPendingExpenseFromReceipt — the DISCORD adapter over the
// shared receipt-expense core (src/lib/data/receipt-expense-core.ts),
// which turns a validated OCR extraction into a PENDING expense
// through the shared write path (expenses-core — the exact insert
// the web uses). The LINE webhook calls the same core with
// source "line_receipt"; nothing below is channel-specific except
// that one constant.
//
// Hard rules from the spec (enforced in the core):
//   • status is ALWAYS "pending" — never confirmed here
//   • source is ALWAYS "discord_receipt"
//   • when the amount is unreadable NOTHING is inserted; the caller
//     tells the user to type /expense instead
//   • only structured data is stored — the image and its URL never
//     reach the database

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  createPendingExpenseFromExtraction,
  DEFAULT_RECEIPT_CATEGORY,
  RECEIPT_NOTE,
} from "@shared/lib/data/receipt-expense-core";
import type { Expense } from "../types/finance";
import type { ReceiptExtraction } from "./receipt-ocr";

export { DEFAULT_RECEIPT_CATEGORY, RECEIPT_NOTE };

/**
 * Creates the pending expense for a linked dashboard user. Returns
 * null when the amount was unreadable — nothing is written in that
 * case. `options.now` is injectable for deterministic date fallbacks.
 */
export async function createPendingExpenseFromReceipt(
  supabase: SupabaseClient,
  userId: string,
  extraction: ReceiptExtraction,
  options: { now?: Date } = {}
): Promise<Expense | null> {
  return createPendingExpenseFromExtraction(
    supabase,
    userId,
    extraction,
    "discord_receipt",
    options
  );
}
