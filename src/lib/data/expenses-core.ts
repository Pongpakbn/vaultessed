// Shared expense domain core — the SINGLE source of truth for the
// expense write path. Consumed by BOTH:
//   • the web app  (expenses.ts — signed-in user's browser client,
//     RLS re-checks ownership via auth.uid())
//   • the Discord bot (discord-bot/src/services/expense-service.ts —
//     server-side service-role client, user_id resolved exclusively
//     from the profiles.discord_user_id account link)
//   • the LINE webhook (src/services/line-finance-adapter.ts — same
//     service-role pattern, resolved from profiles.line_user_id)
//
// Portability rules for this module (the bot compiles it directly):
//   • NO Next.js imports, NO "@/..." aliases — relative imports only
//   • NO client construction — every function takes an injected
//     SupabaseClient; ownership is never caller-supplied
//
// The database speaks snake_case; the app keeps the camelCase domain
// types from ../../types/finance. Row mapping happens here, once.

import type { SupabaseClient } from "@supabase/supabase-js";

import { describeError } from "../supabase/env";
import {
  MAX_MERCHANT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TRANSACTION_AMOUNT,
} from "../constants";
import type {
  Expense,
  ExpenseInput,
  ExpenseSource,
  ExpenseStatus,
} from "../../types/finance";

// ---------- Errors ----------

export type ExpensesErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "not_found"
  | "invalid_input"
  | "duplicate_receipt"
  | "database";

export class ExpensesError extends Error {
  readonly kind: ExpensesErrorKind;

  constructor(kind: ExpensesErrorKind, message: string) {
    super(message);
    this.name = "ExpensesError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to ExpensesError. */
export function isExpensesError(error: unknown): error is ExpensesError {
  return error instanceof ExpensesError;
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `expenses` table. */
export type ExpenseRow = {
  id: string;
  user_id: string;
  amount: number | string;
  merchant_name: string | null;
  expense_date: string;
  category: string;
  payment_method: string | null;
  source: ExpenseSource;
  status: ExpenseStatus;
  note: string | null;
  ai_confidence: number | string | null;
  created_at: string;
  updated_at: string;
  statement_origin?: Expense["statementOrigin"];
  occurred_at?: string | null;
};

/** Insert/update payload (subset of columns). */
export type ExpensePayload = {
  user_id?: string;
  amount?: number;
  merchant_name?: string | null;
  expense_date?: string;
  category?: string;
  payment_method?: string | null;
  source?: ExpenseSource;
  status?: ExpenseStatus;
  note?: string | null;
  ai_confidence?: number | null;
  receipt_hash?: string | null;
  occurred_at?: string | null;
};

export function mapRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    merchantName: row.merchant_name,
    expenseDate: row.expense_date,
    category: row.category,
    paymentMethod: row.payment_method,
    source: row.source,
    ...(row.statement_origin ? { statementOrigin: row.statement_origin } : {}),
    ...(row.occurred_at ? { occurredAt: row.occurred_at } : {}),
    status: row.status,
    note: row.note,
    aiConfidence:
      row.ai_confidence != null ? Number(row.ai_confidence) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Validation ----------

const VALID_SOURCES: readonly ExpenseSource[] = [
  "web",
  "discord_text",
  "discord_receipt",
  "line_text",
  "line_receipt",
  "import_csv",
  "import_scb",
];
const VALID_STATUSES: readonly ExpenseStatus[] = [
  "pending",
  "confirmed",
  "cancelled",
];

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
export function assertValidExpenseInput(
  fields: Partial<ExpenseInput>
): void {
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new ExpensesError("invalid_input", "amount must be greater than 0");
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    fields.amount > MAX_TRANSACTION_AMOUNT
  ) {
    // Same ceiling as the chat side (expense-input-core) so one typo
    // cannot silently store a ฿99M row the web form used to allow.
    throw new ExpensesError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    Math.round(fields.amount * 100) / 100 !== fields.amount
  ) {
    // numeric(12,2) rounds silently — reject instead of storing a
    // different number than the user typed.
    throw new ExpensesError(
      "invalid_input",
      "ระบุจำนวนเงินได้ไม่เกิน 2 ตำแหน่งทศนิยม"
    );
  }
  if ((fields.merchantName?.length ?? 0) > MAX_MERCHANT_LENGTH) {
    throw new ExpensesError(
      "invalid_input",
      `ไปยังยาวเกินไป (สูงสุด ${MAX_MERCHANT_LENGTH} ตัวอักษร)`
    );
  }
  if ((fields.note?.length ?? 0) > MAX_NOTE_LENGTH) {
    throw new ExpensesError(
      "invalid_input",
      `โน้ตยาวเกินไป (สูงสุด ${MAX_NOTE_LENGTH} ตัวอักษร)`
    );
  }
  if ("expenseDate" in fields && !fields.expenseDate) {
    throw new ExpensesError("invalid_input", "expenseDate is required");
  }
  if ("category" in fields && !fields.category?.trim()) {
    throw new ExpensesError("invalid_input", "category is required");
  }
  if (
    "source" in fields &&
    fields.source !== undefined &&
    !VALID_SOURCES.includes(fields.source)
  ) {
    throw new ExpensesError(
      "invalid_input",
      `source must be one of ${VALID_SOURCES.join(", ")}`
    );
  }
  if (
    "status" in fields &&
    fields.status !== undefined &&
    !VALID_STATUSES.includes(fields.status)
  ) {
    throw new ExpensesError(
      "invalid_input",
      `status must be one of ${VALID_STATUSES.join(", ")}`
    );
  }
}

// ---------- Error translation ----------

/** Wraps a PostgREST error as a database (or not-found) ExpensesError. */
export function toExpensesError(error: unknown): ExpensesError {
  const message = (error as { message?: string } | null)?.message ?? "";
  if (/linked_transfer/.test(message)) return new ExpensesError("invalid_input", "รายการนี้เชื่อมเป็นเงินโอนอยู่ กรุณายกเลิกการเชื่อมก่อนเปลี่ยนยอด วันที่ หรือสถานะ");
  if (/linked_refunds|transaction_annotations_refund_expense_id_fkey/.test(message)) return new ExpensesError("invalid_input", "รายการนี้มีเงินคืนที่เชื่อมอยู่ กรุณาตรวจหรือยกเลิกการเชื่อมก่อนเปลี่ยนยอด วันที่ สถานะ หรือลบรายการ");
  if (/invalid_occurrence_time/.test(message)) return new ExpensesError("invalid_input", "เวลาเกิดรายการต้องตรงกับวันที่รายการในประเทศไทย");
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new ExpensesError(
      "not_found",
      "Expense not found (or not owned by the current user)"
    );
  }
  return new ExpensesError("database", describeError(error));
}

// ---------- Write path (client injected — never constructed here) ----------

/**
 * Inserts one expense as `userId` through the injected client and
 * returns the stored row. `options.receiptHash` fingerprints a slip
 * image; storing the same slip twice throws "duplicate_receipt".
 *
 * This is the ONLY expense insert in the codebase. The web passes the
 * signed-in user's client (user_id must equal auth.uid() — enforced
 * again by RLS); the bot passes its service-role client after
 * resolving the user from the Discord account link. Callers must
 * derive `userId` from a trusted identity, never from user input.
 */
export async function insertExpenseRow(
  supabase: SupabaseClient,
  userId: string,
  input: ExpenseInput,
  options: { receiptHash?: string } = {}
): Promise<Expense> {
  assertValidExpenseInput(input);
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      user_id: userId,
      amount: input.amount,
      merchant_name: input.merchantName,
      expense_date: input.expenseDate,
      category: input.category,
      payment_method: input.paymentMethod,
      source: input.source,
      status: input.status,
      note: input.note,
      ai_confidence: input.aiConfidence ?? null,
      ...(input.occurredAt !== undefined ? { occurred_at: input.occurredAt } : {}),
      ...(options.receiptHash ? { receipt_hash: options.receiptHash } : {}),
    })
    .select("*")
    .single();
  if (error) {
    if (options.receiptHash && (error as { code?: string }).code === "23505") {
      throw new ExpensesError("duplicate_receipt", "receipt already recorded");
    }
    throw toExpensesError(error);
  }
  return mapRow(data as ExpenseRow);
}
