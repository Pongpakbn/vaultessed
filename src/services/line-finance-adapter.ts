// LINE finance adapter — the LINE Messaging API's ONLY bridge into
// the finance domain. Everything here follows the Discord adapter's
// security model, one channel over:
//
//   • identity: user_id comes EXCLUSIVELY from the webhook event's
//     source.userId, resolved through profiles.line_user_id — never
//     from message text (a user can never submit an id of their own),
//   • nothing is written for an unlinked LINE user,
//   • validation/insert/pending transitions all delegate to the
//     shared cores (expense-input-core, expenses-core,
//     receipt-expense-core, pending-expense-core) — the exact same
//     code paths the web dashboard and the Discord bot use. No
//     business logic is duplicated here.
//
// source mapping (spec):
//   • text message   → source "line_text",    status "confirmed"
//   • image + OCR    → source "line_receipt", status "pending"

import type { SupabaseClient } from "@supabase/supabase-js";

import { describeError } from "@/lib/supabase/env";
import {
  insertExpenseRow,
  isExpensesError,
} from "@/lib/data/expenses-core";
import { toValidatedExpenseInput } from "@/lib/data/expense-input-core";
import {
  createPendingExpenseFromExtraction,
} from "@/lib/data/receipt-expense-core";
import {
  cancelPendingExpense as cancelForUser,
  confirmPendingExpense as confirmForUser,
  getPendingExpense as getForUser,
  looksLikeExpenseId,
  PendingExpenseError,
  updatePendingExpense as updateForUser,
} from "@/lib/data/pending-expense-core";
import type { PendingExpenseEditInput } from "@/lib/data/pending-expense-core";
import type {
  Expense,
  ExpenseInput,
} from "@/types/finance";
import type { ReceiptExtraction } from "@/lib/ocr/receipt-ocr";

export {
  isPendingExpenseError,
  PendingExpenseError,
  toEditPayload,
} from "@/lib/data/pending-expense-core";
export type {
  PendingExpenseEditInput,
  PendingExpenseErrorKind,
} from "@/lib/data/pending-expense-core";

// ---------- Errors (text path) ----------

export type LineExpenseErrorKind =
  | "invalid_input"
  | "account_not_linked"
  | "database";

export class LineExpenseError extends Error {
  readonly kind: LineExpenseErrorKind;

  constructor(kind: LineExpenseErrorKind, message: string) {
    super(message);
    this.name = "LineExpenseError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to LineExpenseError. */
export function isLineExpenseError(
  error: unknown
): error is LineExpenseError {
  return error instanceof LineExpenseError;
}

// ---------- Input ----------

/** Raw fields parsed from a LINE text message, before validation. */
export type LineExpenseInput = {
  amount: number;
  category: string;
  merchant?: string | null;
  note?: string | null;
  /** YYYY-MM-DD; defaults to today in Asia/Bangkok. */
  date?: string | null;
};

// ---------- Account linking ----------

/** The dashboard account behind a LINE user. */
export type LinkedLineAccount = {
  userId: string;
  displayName: string;
};

/**
 * Looks up the dashboard account linked to a LINE user via
 * profiles.line_user_id (unique index → at most one profile).
 * Returns null when the LINE user has not linked an account.
 *
 * The LINE user id comes from the webhook event's source — never
 * from message content.
 */
export async function resolveLinkedLineAccount(
  supabase: SupabaseClient,
  lineUserId: string
): Promise<LinkedLineAccount | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("line_user_id", lineUserId)
    .maybeSingle();
  if (error) {
    throw new LineExpenseError(
      "database",
      `profiles lookup failed: ${describeError(error)}`
    );
  }
  if (!data) {
    // Surfaced so the operator can grab the LINE user id for the
    // account-link SQL (the id itself is the only thing logged).
    console.info(
      JSON.stringify({
        scope: "line_finance",
        event: "line_user_not_linked",
        lineUserId,
        timestamp: new Date().toISOString(),
      })
    );
    return null;
  }
  const row = data as { id: string; display_name: string | null };
  return {
    userId: row.id,
    displayName: row.display_name?.trim() || "ผู้ใช้",
  };
}

/**
 * Resolves the dashboard user id for a LINE user. Throws
 * "account_not_linked" when no profile is linked — nothing may be
 * written in that case.
 */
async function requireUserIdFromLine(
  supabase: SupabaseClient,
  lineUserId: string
): Promise<string> {
  const account = await resolveLinkedLineAccount(supabase, lineUserId);
  if (!account) {
    throw new LineExpenseError(
      "account_not_linked",
      "กรุณาเชื่อมบัญชี LINE กับ Dashboard ก่อน (ตั้งค่า → การเชื่อมต่อ)"
    );
  }
  return account.userId;
}

// ---------- Text path ----------

/**
 * Validates a parsed LINE text message and maps it to an ExpenseInput
 * through the shared core (source "line_text", status "confirmed").
 * Throws LineExpenseError("invalid_input") with a Thai message that is
 * safe to reply to the user directly.
 */
export function toExpenseInputFromLine(
  input: LineExpenseInput,
  now: Date
): ExpenseInput {
  try {
    return toValidatedExpenseInput(input, now, "line_text");
  } catch (error) {
    if (isExpensesError(error)) {
      throw new LineExpenseError("invalid_input", error.message);
    }
    throw error;
  }
}

/**
 * Creates a CONFIRMED expense from a LINE text message for the linked
 * dashboard user. `options.now` is injectable for deterministic
 * date-default tests.
 */
export async function createExpenseFromLine(
  supabase: SupabaseClient,
  lineUserId: string,
  input: LineExpenseInput,
  options: { now?: Date } = {}
): Promise<Expense> {
  if (!lineUserId?.trim()) {
    throw new LineExpenseError(
      "invalid_input",
      "line user id is required (internal error)"
    );
  }

  // Validate locally first — cheap, and no DB roundtrip for bad input.
  const expenseInput = toExpenseInputFromLine(
    input,
    options.now ?? new Date()
  );

  // Ownership comes ONLY from the account link — never from input.
  const userId = await requireUserIdFromLine(supabase, lineUserId);

  try {
    return await insertExpenseRow(supabase, userId, expenseInput);
  } catch (error) {
    if (isExpensesError(error)) {
      throw new LineExpenseError(
        error.kind === "invalid_input" ? "invalid_input" : "database",
        error.message
      );
    }
    throw error;
  }
}

// ---------- Receipt path ----------

/**
 * Creates a PENDING expense from a validated OCR extraction for the
 * linked dashboard user (source "line_receipt"). Returns null when
 * the amount was unreadable — NOTHING is inserted in that case (the
 * caller asks the user to type the amount instead; 0 is never used).
 * `options.now` is injectable for deterministic date fallbacks.
 */
export async function createPendingExpenseFromLine(
  supabase: SupabaseClient,
  lineUserId: string,
  extraction: ReceiptExtraction,
  options: { now?: Date } = {}
): Promise<Expense | null> {
  const userId = await requireUserIdFromLine(supabase, lineUserId);
  return createPendingExpenseFromExtraction(
    supabase,
    userId,
    extraction,
    "line_receipt",
    options
  );
}

// ---------- Pending review actions (quick replies) ----------

/**
 * Resolves the dashboard user for a pending-action request. uuid
 * shape is checked first (immediate not_found, no DB roundtrip);
 * the account error is mapped into the core's error type so every
 * failure below has ONE shape for the webhook to reply with.
 */
async function resolveForLine(
  supabase: SupabaseClient,
  expenseId: string,
  lineUserId: string
): Promise<string> {
  if (!looksLikeExpenseId(expenseId)) {
    throw new PendingExpenseError("not_found", "ไม่พบรายการนี้");
  }

  let userId: string;
  try {
    userId = await requireUserIdFromLine(supabase, lineUserId);
  } catch (error) {
    if (isLineExpenseError(error)) {
      throw new PendingExpenseError(
        error.kind === "account_not_linked" ? "not_linked" : error.kind,
        error.message
      );
    }
    throw error;
  }
  return userId;
}

/** The owner's pending expense — or a typed error explaining why not. */
export async function getPendingExpenseForLineUser(
  supabase: SupabaseClient,
  expenseId: string,
  lineUserId: string
): Promise<Expense> {
  const userId = await resolveForLine(supabase, expenseId, lineUserId);
  return getForUser(supabase, expenseId, userId);
}

/** Confirms the owner's pending expense (pending → confirmed). */
export async function confirmPendingExpenseForLineUser(
  supabase: SupabaseClient,
  expenseId: string,
  lineUserId: string
): Promise<Expense> {
  const userId = await resolveForLine(supabase, expenseId, lineUserId);
  return confirmForUser(supabase, expenseId, userId);
}

/**
 * Cancels the owner's pending expense (pending → cancelled).
 * The row is NEVER deleted — history is kept.
 */
export async function cancelPendingExpenseForLineUser(
  supabase: SupabaseClient,
  expenseId: string,
  lineUserId: string
): Promise<Expense> {
  const userId = await resolveForLine(supabase, expenseId, lineUserId);
  return cancelForUser(supabase, expenseId, userId);
}

/**
 * Updates the owner's pending expense from a LINE /edit message.
 * status stays "pending" (confirming is a separate explicit action).
 */
export async function updatePendingExpenseForLineUser(
  supabase: SupabaseClient,
  expenseId: string,
  lineUserId: string,
  input: PendingExpenseEditInput
): Promise<Expense> {
  const userId = await resolveForLine(supabase, expenseId, lineUserId);
  return updateForUser(supabase, expenseId, userId, input);
}
