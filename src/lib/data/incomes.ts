// Income data-access layer — the ONLY module allowed to query the
// incomes table. Components talk to these functions, never to
// Supabase directly. Mirrors @/lib/data/expenses.
//
// The write path lives in @/lib/data/incomes-core (shared with the
// Discord bot — one insert path, no duplicated business logic); this
// module owns the signed-in user's read/update/delete surface.
//
// `source` is the recording channel — set here ("web") rather than
// taken from a form, so a future Discord round can add channels
// without a UI change.
//
// Auth model (mirrors the RLS policies in supabase/migrations/004):
//   • not configured      → IncomesError "not_configured"
//   • no signed-in user   → IncomesError "not_authenticated"
//   • row not found / not owned → IncomesError "not_found"
//   • anything else       → IncomesError "database"

import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows } from "./read-all";
import { attachTransactionAnalysis } from "./transaction-analysis";
import { nextMonthStart } from "@/lib/finance-calc";

import {
  assertValidIncomeInput,
  insertIncomeRow,
  isIncomesError,
  mapRow,
  toIncomesError,
  type IncomePayload,
  type IncomeRow,
  IncomesError,
} from "@/lib/data/incomes-core";
import { resolveAuthContext } from "@/lib/data/auth-context";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/env";
import type { Income, IncomeInput } from "@/types/finance";
import { isStatementRecord } from "@/lib/statement-record";

// The error type is shared with the bot through incomes-core —
// re-exported so existing consumers keep their imports.
export { IncomesError, isIncomesError };

// ---------- Update payload ----------

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<IncomeInput>): IncomePayload {
  const payload: IncomePayload = {};
  if ("amount" in changes) payload.amount = changes.amount;
  if ("incomeDate" in changes) payload.income_date = changes.incomeDate;
  if ("incomeType" in changes) payload.income_type = changes.incomeType;
  if ("source" in changes) payload.source = changes.source;
  if ("note" in changes) payload.note = changes.note;
  if ("occurredAt" in changes) payload.occurred_at = changes.occurredAt;
  return payload;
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
    throw new IncomesError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Real income CRUD requires a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

// ---------- Public API ----------

/** All own incomes, newest first. Requires a signed-in user. */
export async function getIncomes(monthStart?: string): Promise<Income[]> {
  const { supabase } = await requireAuthContext();
  const rows = await readAllRows<IncomeRow>((from, to) => {
    let query = supabase.from("incomes").select("*");
    if (monthStart) query = query.gte("income_date", monthStart).lt("income_date", nextMonthStart(monthStart));
    return query.order("income_date", { ascending: false })
    .order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)
  }).catch(error => { throw toIncomesError(error); });
  return (await attachTransactionAnalysis(supabase, null, [], rows.map(mapRow))).incomes;
}

/**
 * Inserts one income for the signed-in user through the shared core
 * (`source` is the channel and is set here — never from a form).
 */
export async function createIncome(input: IncomeInput): Promise<Income> {
  const { supabase, userId } = await requireAuthContext();
  return insertIncomeRow(supabase, userId, { ...input, source: "web" });
}

/**
 * Updates an income with only the changed fields, filtered by BOTH id
 * and user ownership. Returns the updated row, or null when there was
 * nothing to change.
 */
export async function updateIncome(
  id: string,
  changes: Partial<IncomeInput>
): Promise<Income | null> {
  assertValidIncomeInput(changes);
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const { supabase, userId } = await requireAuthContext();
  const current = await supabase.from("incomes").select("*").eq("id", id).eq("user_id", userId).single();
  if (current.error) throw toIncomesError(current.error);
  if (isStatementRecord(mapRow(current.data as IncomeRow))) throw new IncomesError("invalid_input", "รายการจาก Statement แก้ไขไม่ได้");
  const { data, error } = await supabase
    .from("incomes")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never update unfiltered
    .select("*")
    .single();
  if (error) throw toIncomesError(error);
  return mapRow(data as IncomeRow);
}

/**
 * Deletes an income, filtered by BOTH id and user ownership.
 * Throws not_found when the row does not exist (or is not owned).
 */
export async function deleteIncome(id: string): Promise<void> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("incomes")
    .delete()
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never delete unfiltered
    .select("*");
  if (error) throw toIncomesError(error);
  if (!data || data.length === 0) {
    throw new IncomesError(
      "not_found",
      "Income not found (or not owned by the current user)"
    );
  }
}
