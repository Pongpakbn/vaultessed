// createPendingExpenseFromExtraction — turns a validated OCR
// extraction into a PENDING expense through the shared write path
// (expenses-core — the exact insert the web uses). Shared by every
// receipt intake adapter (Discord image messages, LINE image
// messages); the adapter passes only its own `source` value.
//
// Hard rules from the spec:
//   • status is ALWAYS "pending" — never confirmed here
//   • when the amount is unreadable NOTHING is inserted (the expenses
//     table requires amount > 0); the caller tells the user to type
//     the expense manually instead
//   • only structured data is stored — the image and its URL never
//     reach the database
//
// Portability rules (the Discord bot compiles this directly): NO
// Next.js imports, NO "@/..." aliases — relative imports only.

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  insertExpenseRow,
  mapRow,
  toExpensesError,
  type ExpenseRow,
} from "./expenses-core";
import { todayInBangkok } from "../dates";
import type { Expense, ExpenseSource } from "../../types/finance";
import type { ReceiptExtraction } from "../ocr/receipt-ocr";

/** Fixed note marking OCR-created rows. */
export const RECEIPT_NOTE = "สร้างจากสลิป รอการยืนยัน";

/** Category used when the extraction could not determine one. */
export const DEFAULT_RECEIPT_CATEGORY = "อื่น ๆ";

/**
 * Creates the pending expense for an already-resolved dashboard user
 * (identity resolution is the adapter's job — never trust input).
 * `source` is the calling channel's receipt source
 * ("discord_receipt" / "line_receipt"). Returns null when the amount
 * was unreadable — nothing is written in that case. `options.now` is
 * injectable for deterministic date fallbacks; `options.receiptHash`
 * (see receiptHash) makes a second copy of the same slip throw
 * "duplicate_receipt".
 */
export async function createPendingExpenseFromExtraction(
  supabase: SupabaseClient,
  userId: string,
  extraction: ReceiptExtraction,
  source: Extract<ExpenseSource, "discord_receipt" | "line_receipt">,
  options: { now?: Date; receiptHash?: string } = {}
): Promise<Expense | null> {
  if (extraction.amount == null) {
    return null; // amount is NOT NULL + CHECK (>0) in the DB — no insert
  }

  return insertExpenseRow(supabase, userId, {
    amount: extraction.amount,
    merchantName: extraction.merchantName,
    expenseDate:
      extraction.expenseDate ?? todayInBangkok(options.now ?? new Date()),
    category: extraction.category ?? DEFAULT_RECEIPT_CATEGORY,
    paymentMethod: extraction.paymentMethod,
    source,
    status: "pending",
    note: RECEIPT_NOTE,
    aiConfidence: extraction.confidence,
  }, { receiptHash: options.receiptHash });
}

/** Hex sha256 of a slip image. Only this fingerprint is stored, never
 *  the image, so a resent slip can be recognised. */
export async function receiptHash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

/**
 * The user's live (pending or confirmed) expense created from this
 * slip, or null. Cancelled rows don't count, so a slip cancelled by
 * mistake can be sent again.
 */
export async function findExpenseByReceiptHash(
  supabase: SupabaseClient,
  userId: string,
  hash: string
): Promise<Expense | null> {
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("user_id", userId)
    .eq("receipt_hash", hash)
    .neq("status", "cancelled")
    .maybeSingle();
  if (error) throw toExpensesError(error);
  return data ? mapRow(data as ExpenseRow) : null;
}
