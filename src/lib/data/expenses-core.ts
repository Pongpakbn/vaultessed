// Expense domain core — the validation and error messages of the expense
// write path, consumed by expenses.ts.
//
// NO Next.js imports, NO "@/..." aliases — relative imports only.

import { describeError } from "../supabase/env";
import {
  MAX_MERCHANT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TRANSACTION_AMOUNT,
} from "../constants";
import type {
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

// ---------- Validation ----------

const VALID_SOURCES: readonly ExpenseSource[] = [
  "web",
  "discord_text",
  "discord_receipt",
  "chat_text",
  "chat_receipt",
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
      "The amount is too high (up to 10,000,000 baht)"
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
      "Amounts can have up to 2 decimal places"
    );
  }
  if ((fields.merchantName?.length ?? 0) > MAX_MERCHANT_LENGTH) {
    throw new ExpensesError(
      "invalid_input",
      `The payee is too long (up to ${MAX_MERCHANT_LENGTH} characters)`
    );
  }
  if ((fields.note?.length ?? 0) > MAX_NOTE_LENGTH) {
    throw new ExpensesError(
      "invalid_input",
      `The note is too long (up to ${MAX_NOTE_LENGTH} characters)`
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
  if (/linked_transfer/.test(message)) return new ExpensesError("invalid_input", "This entry is linked as a transfer. Unlink it before changing the amount, date or status");
  if (/linked_refunds|transaction_annotations_refund_expense_id_fkey/.test(message)) return new ExpensesError("invalid_input", "This entry has a linked refund. Check or unlink it before changing the amount, date or status, or deleting the entry");
  if (/invalid_occurrence_time/.test(message)) return new ExpensesError("invalid_input", "The transaction time must match the entry date in Thailand");
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new ExpensesError(
      "not_found",
      "Expense not found (or not owned by the current user)"
    );
  }
  return new ExpensesError("database", describeError(error));
}
