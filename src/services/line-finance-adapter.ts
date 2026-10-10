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

import { todayInBangkok } from "@/lib/dates";

import { describeError } from "@/lib/supabase/env";
import {
  insertExpenseRow,
  isExpensesError,
  mapRow as mapExpenseRow,
  type ExpenseRow,
} from "@/lib/data/expenses-core";
import { toValidatedExpenseInput } from "@/lib/data/expense-input-core";
import {
  createPendingExpenseFromExtraction,
} from "@/lib/data/receipt-expense-core";
import {
  cancelPendingExpense as cancelForUser,
  confirmPendingExpense as confirmForUser,
  getPendingExpense as getForUser,
  listPendingExpenses as listForUser,
  looksLikeExpenseId,
  PendingExpenseError,
  updatePendingExpense as updateForUser,
} from "@/lib/data/pending-expense-core";
import type { PendingExpenseEditInput } from "@/lib/data/pending-expense-core";
import {
  insertIncomeRow,
  isIncomesError,
} from "@/lib/data/incomes-core";
import { toValidatedIncomeInput } from "@/lib/data/income-input-core";
import {
  loadFinanceSnapshot,
  type FinanceSnapshot,
} from "@/lib/data/dashboard-core";
import type { UpcomingBill } from "@/lib/finance-calc";
import type {
  Expense,
  ExpenseInput,
  Income,
  IncomeInput,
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
    console.info(
      JSON.stringify({
        scope: "line_finance",
        event: "line_user_not_linked",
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

// ---------- Income path ----------
// LineExpenseError is the adapter's single error class — its kinds
// cover every write path (invalid_input / account_not_linked /
// / database), income included.

/** Raw fields parsed from a LINE "รายรับ ..." text message. */
export type LineIncomeInput = {
  amount: number;
  incomeType: string;
  note?: string | null;
  /** YYYY-MM-DD; defaults to today in Asia/Bangkok. */
  date?: string | null;
};

/**
 * Creates an income (source "line_text") for the linked dashboard
 * user through the shared incomes-core insert — the exact path the
 * web form and Discord /income use. Incomes have no review step.
 */
export async function createIncomeFromLine(
  supabase: SupabaseClient,
  lineUserId: string,
  input: LineIncomeInput,
  options: { now?: Date } = {}
): Promise<Income> {
  if (!lineUserId?.trim()) {
    throw new LineExpenseError(
      "invalid_input",
      "line user id is required (internal error)"
    );
  }

  let incomeInput: IncomeInput & { source: string };
  try {
    incomeInput = toValidatedIncomeInput(
      input,
      options.now ?? new Date(),
      "line_text"
    );
  } catch (error) {
    if (isIncomesError(error)) {
      throw new LineExpenseError("invalid_input", error.message);
    }
    throw error;
  }

  const userId = await requireUserIdFromLine(supabase, lineUserId);

  try {
    return await insertIncomeRow(supabase, userId, incomeInput);
  } catch (error) {
    if (isIncomesError(error)) {
      throw new LineExpenseError(
        error.kind === "invalid_input" ? "invalid_input" : "database",
        error.message
      );
    }
    throw error;
  }
}

// ---------- Summary / bills (read paths) ----------

/**
 * The month snapshot (income, confirmed expenses, recorded balance,
 * safe-to-spend, pending count) from the SAME dashboard-core the
 * dashboard page uses — numbers can never drift between channels.
 * Returns null when the LINE user is not linked.
 */
export async function getMonthlySummaryForLine(
  supabase: SupabaseClient,
  lineUserId: string,
  monthStart: string,
  now: Date
): Promise<FinanceSnapshot | null> {
  const account = await resolveLinkedLineAccount(supabase, lineUserId);
  if (!account) return null;
  return loadFinanceSnapshot(supabase, account.userId, monthStart, now);
}

/**
 * The user's upcoming active bills (next due dates). Returns null
 * when the LINE user is not linked.
 */
export async function getUpcomingBillsForLine(
  supabase: SupabaseClient,
  lineUserId: string,
  now: Date
): Promise<UpcomingBill[] | null> {
  const account = await resolveLinkedLineAccount(supabase, lineUserId);
  if (!account) return null;
  // Bangkok month, not the server's UTC month (17:00–07:00 UTC the
  // ISO date is already "tomorrow"/"yesterday" relative to Thailand).
  const monthStart = `${todayInBangkok(now).slice(0, 7)}-01`;
  const snapshot = await loadFinanceSnapshot(
    supabase,
    account.userId,
    monthStart,
    now
  );
  return snapshot.upcomingBills;
}

// ---------- Bill payments ----------

export type LineBillPaymentResult =
  | { kind: "paid"; expense: Expense }
  | { kind: "already_paid" }
  | { kind: "not_found" };

/**
 * Pays one occurrence of a bill for the linked user (LINE "บันทึกจ่าย"
 * button): the same transaction as the web, through
 * pay_recurring_bill_for_user (migration 022) with source "line_text".
 * The bill id from the button is checked against the resolved user.
 */
export async function payBillForLineUser(
  supabase: SupabaseClient,
  lineUserId: string,
  billId: string,
  dueDate: string
): Promise<LineBillPaymentResult> {
  const userId = await requireUserIdFromLine(supabase, lineUserId);
  const { data, error } = await supabase.rpc("pay_recurring_bill_for_user", {
    p_user_id: userId,
    p_bill_id: billId,
    p_due_date: dueDate,
    p_source: "line_text",
  });
  if (error) {
    if (error.message.includes("already_paid")) return { kind: "already_paid" };
    if (error.message.includes("bill_not_found")) return { kind: "not_found" };
    throw new LineExpenseError(
      "database",
      `bill payment failed: ${describeError(error)}`
    );
  }
  return { kind: "paid", expense: mapExpenseRow(data as ExpenseRow) };
}

// ---------- Notification preferences ----------
// Backed by notification_settings (migration 011) — the SAME table
// the /settings/notifications page writes. /notify covers the two
// toggles it always had; a missing row means everything OFF (opt-in).

/** Effective switches — a missing settings row means everything OFF. */
export type LineNotificationPrefs = {
  billsEnabled: boolean;
  pendingEnabled: boolean;
};

type SettingsToggleRow = {
  bill_reminder_enabled: boolean | null;
  pending_receipt_reminder_enabled: boolean | null;
};

function prefsFromRow(row: SettingsToggleRow | null): LineNotificationPrefs {
  return {
    billsEnabled: row?.bill_reminder_enabled ?? false,
    pendingEnabled: row?.pending_receipt_reminder_enabled ?? false,
  };
}

/**
 * Reads the user's notification switches. Unlinked users get null —
 * the caller replies with the linking instruction instead.
 */
export async function getLineNotificationPrefs(
  supabase: SupabaseClient,
  lineUserId: string
): Promise<LineNotificationPrefs | null> {
  const account = await resolveLinkedLineAccount(supabase, lineUserId);
  if (!account) return null;

  const { data, error } = await supabase
    .from("notification_settings")
    .select("bill_reminder_enabled, pending_receipt_reminder_enabled")
    .eq("user_id", account.userId)
    .maybeSingle();
  if (error) {
    throw new LineExpenseError(
      "database",
      `notification prefs lookup failed: ${describeError(error)}`
    );
  }
  return prefsFromRow(data as SettingsToggleRow | null);
}

/**
 * Upserts the user's switches (partial — only provided keys change;
 * the first toggle-on INSERTs the row, like the settings page).
 */
export async function setLineNotificationPrefs(
  supabase: SupabaseClient,
  lineUserId: string,
  changes: { billsEnabled?: boolean; pendingEnabled?: boolean }
): Promise<LineNotificationPrefs> {
  const account = await resolveLinkedLineAccount(supabase, lineUserId);
  if (!account) {
    throw new LineExpenseError(
      "account_not_linked",
      "กรุณาเชื่อมบัญชี LINE กับ Dashboard ก่อน"
    );
  }

  const { data, error } = await supabase
    .from("notification_settings")
    .upsert(
      {
        user_id: account.userId,
        ...(changes.billsEnabled == null
          ? {}
          : { bill_reminder_enabled: changes.billsEnabled }),
        ...(changes.pendingEnabled == null
          ? {}
          : { pending_receipt_reminder_enabled: changes.pendingEnabled }),
      },
      { onConflict: "user_id" }
    )
    .select("bill_reminder_enabled, pending_receipt_reminder_enabled")
    .single();
  if (error) {
    throw new LineExpenseError(
      "database",
      `notification prefs write failed: ${describeError(error)}`
    );
  }
  return prefsFromRow(data as SettingsToggleRow);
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
  options: { now?: Date; receiptHash?: string } = {}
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

/**
 * The linked account's pending expenses, oldest first — null when the
 * LINE user has no linked account (the caller replies with linking
 * info).
 */
export async function listPendingExpensesForLineUser(
  supabase: SupabaseClient,
  lineUserId: string,
  limit = 10
): Promise<Expense[] | null> {
  const account = await resolveLinkedLineAccount(supabase, lineUserId);
  if (!account) return null;
  return listForUser(supabase, account.userId, limit);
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
