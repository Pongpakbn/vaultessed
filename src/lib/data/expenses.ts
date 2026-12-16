// Expense data-access layer — the ONLY module allowed to query the
// expenses table. Components talk to these functions, never to
// Supabase directly.
//
// The expense write path (validation, row mapping, insert) lives in
// expenses-core.ts; this module binds that core to the signed-in user's browser client.
//
// Auth model (mirrors the RLS policies in supabase/migrations/002):
//   • not configured      → ExpensesError "not_configured"
//   • no signed-in user   → ExpensesError "not_authenticated"
//     (real CRUD requires an authenticated user — no fake user id)
//   • row not found / not
//     owned by the caller → ExpensesError "not_found"
//   • anything else       → ExpensesError "database"
//
// Updates and deletes always filter by BOTH id and user ownership —
// never unfiltered.

import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows } from "./read-all";
import { attachTransactionAnalysis } from "./transaction-analysis";

import {
  assertValidExpenseInput,
  ExpensesError,
  insertExpenseRow,
  mapRow,
  toExpensesError,
  type ExpensePayload,
  type ExpenseRow,
} from "@/lib/data/expenses-core";
import { resolveAuthContext } from "@/lib/data/auth-context";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/env";
import { nextMonthStart, type ExpenseScope } from "@/lib/finance-calc";
import type { Expense, ExpenseInput } from "@/types/finance";
import { isStatementRecord } from "@/lib/statement-record";

// ---------- Errors (single source in expenses-core, re-exported) ----------

export {
  ExpensesError,
  isExpensesError,
  type ExpensesErrorKind,
} from "@/lib/data/expenses-core";

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<ExpenseInput>): ExpensePayload {
  const payload: ExpensePayload = {};
  if ("amount" in changes) payload.amount = changes.amount;
  if ("merchantName" in changes) payload.merchant_name = changes.merchantName;
  if ("expenseDate" in changes) payload.expense_date = changes.expenseDate;
  if ("category" in changes) payload.category = changes.category;
  if ("paymentMethod" in changes) {
    payload.payment_method = changes.paymentMethod;
  }
  if ("source" in changes) payload.source = changes.source;
  if ("status" in changes) payload.status = changes.status;
  if ("note" in changes) payload.note = changes.note;
  if ("occurredAt" in changes) payload.occurred_at = changes.occurredAt;
  return payload;
}

// ---------- Validation (shared rules in expenses-core) ----------

/** Validates changes against the shared rules in expenses-core. */
function assertValid(fields: Partial<ExpenseInput>): void {
  assertValidExpenseInput(fields);
}

// ---------- Context guard ----------

/**
 * Everything below needs (1) Supabase configured and (2) a signed-in
 * user — the RLS policies reject anything else, so we fail fast with
 * a clear error instead of a confusing empty result.
 */
async function requireAuthContext(): Promise<{
  supabase: SupabaseClient;
  userId: string;
}> {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new ExpensesError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Real expense CRUD requires a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

// ---------- Public API ----------

/** Own expenses in `scope` (one month, or every pending row), newest
 *  first. Requires a signed-in user. */
export async function getExpenses(scope: ExpenseScope | "all"): Promise<Expense[]> {
  const { supabase } = await requireAuthContext();
  const rows = await readAllRows<ExpenseRow>((from, to) => {
    const base = supabase.from("expenses").select("*");
    const scoped =
    scope === "all" ? base : scope === "pending"
      ? base.eq("status", "pending")
      : base.gte("expense_date", scope).lt("expense_date", nextMonthStart(scope));
    return scoped.order("expense_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to);
  }).catch(error => { throw toExpensesError(error); });
  return (await attachTransactionAnalysis(supabase, null, rows.map(mapRow), [])).expenses;
}

/** Own expenses dated from `from` to `to` inclusive (YYYY-MM-DD), newest first. For screens that only look at a few weeks. */
export async function getExpensesBetween(from: string, to: string): Promise<Expense[]> {
  const { supabase } = await requireAuthContext();
  const rows = await readAllRows<ExpenseRow>((start, end) =>
    supabase.from("expenses").select("*").gte("expense_date", from).lte("expense_date", to)
      .order("expense_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: true }).range(start, end)
  ).catch(error => { throw toExpensesError(error); });
  return (await attachTransactionAnalysis(supabase, null, rows.map(mapRow), [])).expenses;
}

/**
 * Inserts one expense for the signed-in user; returns the stored row.
 * The insert itself lives in expenses-core — user_id here is the
 * authenticated user's id, enforced again by RLS.
 */
export async function createExpense(input: ExpenseInput): Promise<Expense> {
  const { supabase, userId } = await requireAuthContext();
  return insertExpenseRow(supabase, userId, input);
}

/**
 * Updates an expense with only the changed fields, filtered by BOTH id
 * and user ownership. Returns the updated row, or null when there was
 * nothing to change.
 */
export async function updateExpense(
  id: string,
  changes: Partial<ExpenseInput>
): Promise<Expense | null> {
  assertValid(changes);
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const { supabase, userId } = await requireAuthContext();
  const current = await supabase.from("expenses").select("*").eq("id", id).eq("user_id", userId).single();
  if (current.error) throw toExpensesError(current.error);
  if (isStatementRecord(mapRow(current.data as ExpenseRow))) throw new ExpensesError("invalid_input", "รายการจาก Statement แก้ไขไม่ได้");
  const { data, error } = await supabase
    .from("expenses")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never update unfiltered
    .select("*")
    .single();
  if (error) throw toExpensesError(error);
  return mapRow(data as ExpenseRow);
}

/**
 * Deletes an expense, filtered by BOTH id and user ownership.
 * Throws not_found when the row does not exist (or is not owned).
 */
export async function deleteExpense(id: string): Promise<void> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never delete unfiltered
    .select("*");
  if (error) throw toExpensesError(error);
  if (!data || data.length === 0) {
    throw new ExpensesError(
      "not_found",
      "Expense not found (or not owned by the current user)"
    );
  }
}
