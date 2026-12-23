// Income domain core — the validation and error messages of the income
// write path, consumed by incomes.ts.
//
// NO Next.js imports, NO "@/..." aliases — relative imports only.
//
// `source` is the recording channel — the CALLER sets it ("web");
// it is never taken from a form.

import { describeError } from "../supabase/env";
import { MAX_TRANSACTION_AMOUNT } from "../constants";
import type { IncomeInput } from "../../types/finance";

// ---------- Errors ----------

export type IncomesErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "not_found"
  | "invalid_input"
  | "database";

export class IncomesError extends Error {
  readonly kind: IncomesErrorKind;

  constructor(kind: IncomesErrorKind, message: string) {
    super(message);
    this.name = "IncomesError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to IncomesError. */
export function isIncomesError(error: unknown): error is IncomesError {
  return error instanceof IncomesError;
}

// ---------- Validation ----------

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
export function assertValidIncomeInput(fields: Partial<IncomeInput>): void {
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new IncomesError("invalid_input", "amount must be greater than 0");
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    fields.amount > MAX_TRANSACTION_AMOUNT
  ) {
    throw new IncomesError(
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
    throw new IncomesError(
      "invalid_input",
      "Amounts can have up to 2 decimal places"
    );
  }
  if ("incomeDate" in fields && !fields.incomeDate) {
    throw new IncomesError("invalid_input", "incomeDate is required");
  }
  if ("incomeType" in fields && !fields.incomeType?.trim()) {
    throw new IncomesError("invalid_input", "incomeType is required");
  }
}

// ---------- Error translation ----------

/** Wraps a PostgREST error as a database (or not-found) IncomesError. */
export function toIncomesError(error: unknown): IncomesError {
  const message = (error as { message?: string } | null)?.message ?? "";
  if (/linked_transfer/.test(message)) return new IncomesError("invalid_input", "This entry is linked as a transfer. Unlink it before changing the amount or date");
  if (/refund_exceeds_expense/.test(message)) return new IncomesError("invalid_input", "Total refunds cannot be more than the original expense, and the refund date cannot be before the purchase or after today");
  if (/invalid_occurrence_time/.test(message)) return new IncomesError("invalid_input", "The transaction time must match the entry date in Thailand");
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new IncomesError(
      "not_found",
      "Income not found (or not owned by the current user)"
    );
  }
  return new IncomesError("database", describeError(error));
}
