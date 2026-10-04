// Pending-expense transitions shared by every intake adapter (the
// Discord review buttons today, the LINE quick replies in the
// webhook). Identity-agnostic by design: the ADAPTER resolves the
// dashboard user id from its own account link
// (profiles.discord_user_id / profiles.line_user_id) — user ids
// NEVER come from user input. This core then enforces on every read
// and write:
//   1. the expense is loaded filtered by BOTH id and user_id — a
//      wrong id and someone else's id are indistinguishable
//      ("not_found", leaking nothing),
//   2. status must be "pending" before any change, and the UPDATE's
//      WHERE clause re-checks it so double-clicks and races are
//      no-ops.
//
// Cancel NEVER deletes — the row is kept with status "cancelled".
// Edits keep status "pending" (confirming is a separate, explicit
// action). All writes go through the caller-injected Supabase
// client (the adapters hold the server-side service-role client).
//
// Portability rules (the Discord bot compiles this directly): NO
// Next.js imports, NO "@/..." aliases — relative imports only.

import type { SupabaseClient } from "@supabase/supabase-js";

import { CATEGORIES } from "../constants";
import { describeError } from "../supabase/env";
import { isRealIsoDate } from "../dates";
import { mapRow, type ExpenseRow } from "./expenses-core";
import type { Expense } from "../../types/finance";

// ---------- Errors ----------

export type PendingExpenseErrorKind =
  | "not_linked" // thrown by adapters before calling this core
  | "not_found" // wrong id OR not the owner — indistinguishable by design
  | "not_pending" // already confirmed/cancelled (or someone won the race)
  | "invalid_input"
  | "database";

export class PendingExpenseError extends Error {
  readonly kind: PendingExpenseErrorKind;

  constructor(kind: PendingExpenseErrorKind, message: string) {
    super(message);
    this.name = "PendingExpenseError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to PendingExpenseError. */
export function isPendingExpenseError(
  error: unknown
): error is PendingExpenseError {
  return error instanceof PendingExpenseError;
}

function toServiceError(error: unknown): PendingExpenseError {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    // The UPDATE found no matching pending row — someone else (or an
    // earlier click) already transitioned it.
    return new PendingExpenseError(
      "not_pending",
      "รายการนี้ถูกดำเนินการไปแล้ว"
    );
  }
  return new PendingExpenseError("database", describeError(error));
}

// ---------- Id guard ----------

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Looks like a uuid — anything else is an immediate not_found. */
export function looksLikeExpenseId(id: string | null | undefined): boolean {
  return UUID_RE.test(id?.trim() ?? "");
}

// ---------- Load ----------

/** The owner's expense — ownership is ALWAYS part of the filter. */
async function loadOwnedExpense(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string
): Promise<Expense> {
  if (!looksLikeExpenseId(expenseId)) {
    throw new PendingExpenseError("not_found", "ไม่พบรายการนี้");
  }

  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", expenseId)
    .eq("user_id", userId) // ownership — never load without it
    .maybeSingle();
  if (error) throw toServiceError(error);
  if (!data) {
    throw new PendingExpenseError(
      "not_found",
      "ไม่พบรายการนี้ (หรือไม่ใช่รายการของคุณ)"
    );
  }
  return mapRow(data as ExpenseRow);
}

/** Loads the expense only when it is the owner's AND still pending. */
async function loadPendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string
): Promise<Expense> {
  const expense = await loadOwnedExpense(supabase, expenseId, userId);
  if (expense.status !== "pending") {
    throw new PendingExpenseError(
      "not_pending",
      "รายการนี้ถูกดำเนินการไปแล้ว"
    );
  }
  return expense;
}

// ---------- Public API ----------

/** The owner's pending expense — or a typed error explaining why not. */
export async function getPendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string
): Promise<Expense> {
  return loadPendingExpense(supabase, expenseId, userId);
}

/**
 * The owner's pending expenses, oldest first — the chat's way back to
 * review cards that have scrolled out of history.
 */
export async function listPendingExpenses(
  supabase: SupabaseClient,
  userId: string,
  limit = 10
): Promise<Expense[]> {
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("user_id", userId) // ownership — never load without it
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw toServiceError(error);
  return (data ?? []).map((row) => mapRow(row as ExpenseRow));
}

/** Shared UPDATE with the status guard in the WHERE clause. */
async function transitionStatus(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string,
  target: "confirmed" | "cancelled"
): Promise<Expense> {
  await loadPendingExpense(supabase, expenseId, userId);

  const { data, error } = await supabase
    .from("expenses")
    .update({ status: target })
    .eq("id", expenseId)
    .eq("user_id", userId) // ownership filter — never update unfiltered
    .eq("status", "pending") // race/double-click guard at the database
    .select("*")
    .single();
  if (error) throw toServiceError(error);
  return mapRow(data as ExpenseRow);
}

/** Confirms the owner's pending expense (pending → confirmed). */
export async function confirmPendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string
): Promise<Expense> {
  return transitionStatus(supabase, expenseId, userId, "confirmed");
}

/**
 * Cancels the owner's pending expense (pending → cancelled).
 * The row is NEVER deleted — history is kept.
 */
export async function cancelPendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string
): Promise<Expense> {
  return transitionStatus(supabase, expenseId, userId, "cancelled");
}

// ---------- Editing ----------

/** Editable fields as they arrive from an adapter UI (all strings). */
export type PendingExpenseEditInput = {
  amount?: string | number | null;
  merchantName?: string | null;
  expenseDate?: string | null;
  category?: string | null;
  paymentMethod?: string | null;
  note?: string | null;
};

const MAX_MERCHANT_LENGTH = 100;
const MAX_PAYMENT_METHOD_LENGTH = 30;
const MAX_NOTE_LENGTH = 200;
const MAX_AMOUNT = 10_000_000;

function trimToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Validates adapter input and builds the DB payload. Empty optional
 * fields clear to null; amount/date/category are required and must
 * pass the same rules as the chat-typed expense commands.
 */
export function toEditPayload(
  input: PendingExpenseEditInput
): {
  amount: number;
  merchant_name: string | null;
  expense_date: string;
  category: string;
  payment_method: string | null;
  note: string | null;
} {
  const amount = Number(
    typeof input.amount === "string" ? input.amount.trim() : input.amount
  );
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new PendingExpenseError(
      "invalid_input",
      "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
  }
  if (amount > MAX_AMOUNT) {
    throw new PendingExpenseError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }

  const merchantName = trimToNull(input.merchantName);
  if (merchantName && merchantName.length > MAX_MERCHANT_LENGTH) {
    throw new PendingExpenseError(
      "invalid_input",
      `ชื่อร้านค้ายาวเกินไป (สูงสุด ${MAX_MERCHANT_LENGTH} ตัวอักษร)`
    );
  }

  const expenseDate = input.expenseDate?.trim() ?? "";
  if (!isRealIsoDate(expenseDate)) {
    throw new PendingExpenseError(
      "invalid_input",
      "รูปแบบวันที่ไม่ถูกต้อง — ต้องเป็น YYYY-MM-DD เช่น 2026-10-02"
    );
  }

  const category = input.category?.trim() ?? "";
  if (!(CATEGORIES as readonly string[]).includes(category)) {
    throw new PendingExpenseError(
      "invalid_input",
      `หมวดหมู่ไม่ถูกต้อง — ต้องเป็นหนึ่งใน: ${CATEGORIES.join(", ")}`
    );
  }

  const paymentMethod = trimToNull(input.paymentMethod);
  if (paymentMethod && paymentMethod.length > MAX_PAYMENT_METHOD_LENGTH) {
    throw new PendingExpenseError(
      "invalid_input",
      `วิธีชำระเงินยาวเกินไป (สูงสุด ${MAX_PAYMENT_METHOD_LENGTH} ตัวอักษร)`
    );
  }

  const note = trimToNull(input.note);
  if (note && note.length > MAX_NOTE_LENGTH) {
    throw new PendingExpenseError(
      "invalid_input",
      `โน้ตยาวเกินไป (สูงสุด ${MAX_NOTE_LENGTH} ตัวอักษร)`
    );
  }

  return {
    amount,
    merchant_name: merchantName,
    expense_date: expenseDate,
    category,
    payment_method: paymentMethod,
    note,
  };
}

/**
 * Updates the owner's pending expense. status stays "pending"
 * (confirming is a separate explicit action) and the UPDATE re-checks
 * ownership + pending in its WHERE clause.
 */
export async function updatePendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  userId: string,
  input: PendingExpenseEditInput
): Promise<Expense> {
  const payload = toEditPayload(input);
  await loadPendingExpense(supabase, expenseId, userId);

  const { data, error } = await supabase
    .from("expenses")
    .update(payload)
    .eq("id", expenseId)
    .eq("user_id", userId) // ownership filter
    .eq("status", "pending") // still pending — re-checked at the DB
    .select("*")
    .single();
  if (error) throw toServiceError(error);
  return mapRow(data as ExpenseRow);
}
