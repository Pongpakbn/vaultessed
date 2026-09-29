// Income data-access layer — the ONLY module allowed to query the
// incomes table. Components talk to these functions, never to
// Supabase directly. Mirrors @/lib/data/expenses.
//
// The database speaks snake_case; the app keeps the camelCase domain
// types from @/types/finance.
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

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import { incomesInMonth, totalIncomes } from "@/lib/finance-calc";
import type { Income, IncomeInput } from "@/types/finance";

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

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `incomes` table. */
type IncomeRow = {
  id: string;
  user_id: string;
  amount: number | string;
  income_date: string;
  income_type: string;
  source: string;
  note: string | null;
  created_at: string;
  updated_at: string;
};

/** Insert/update payload (subset of columns). */
type IncomePayload = {
  user_id?: string;
  amount?: number;
  income_date?: string;
  income_type?: string;
  source?: string;
  note?: string | null;
};

function mapRow(row: IncomeRow): Income {
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    incomeDate: row.income_date,
    incomeType: row.income_type,
    source: row.source,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<IncomeInput>): IncomePayload {
  const payload: IncomePayload = {};
  if ("amount" in changes) payload.amount = changes.amount;
  if ("incomeDate" in changes) payload.income_date = changes.incomeDate;
  if ("incomeType" in changes) payload.income_type = changes.incomeType;
  if ("source" in changes) payload.source = changes.source;
  if ("note" in changes) payload.note = changes.note;
  return payload;
}

// ---------- Validation ----------

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(fields: Partial<IncomeInput>): void {
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new IncomesError("invalid_input", "amount must be greater than 0");
  }
  if ("incomeDate" in fields && !fields.incomeDate) {
    throw new IncomesError("invalid_input", "incomeDate is required");
  }
  if ("incomeType" in fields && !fields.incomeType?.trim()) {
    throw new IncomesError("invalid_input", "incomeType is required");
  }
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
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    throw new IncomesError("not_configured", SUPABASE_NOT_CONFIGURED_MESSAGE);
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new IncomesError(
      "not_authenticated",
      "Real income CRUD requires a signed-in user (auth session missing)"
    );
  }

  return { supabase, userId: data.user.id };
}

/** Wraps a PostgREST error as a database (or not-found) IncomesError. */
function toIncomesError(error: unknown): IncomesError {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new IncomesError(
      "not_found",
      "Income not found (or not owned by the current user)"
    );
  }
  return new IncomesError("database", describeError(error));
}

// ---------- Public API ----------

/** All own incomes, newest first. Requires a signed-in user. */
export async function getIncomes(): Promise<Income[]> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("incomes")
    .select("*")
    .order("income_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw toIncomesError(error);
  return (data as IncomeRow[]).map(mapRow);
}

/**
 * Inserts one income for the signed-in user. `source` is the channel
 * and is set here — never from a form.
 */
export async function createIncome(input: IncomeInput): Promise<Income> {
  assertValid(input);
  const { supabase, userId } = await requireAuthContext();

  const { data, error } = await supabase
    .from("incomes")
    .insert({
      user_id: userId, // must equal auth.uid() — enforced again by RLS
      amount: input.amount,
      income_date: input.incomeDate,
      income_type: input.incomeType,
      source: "web",
      note: input.note,
    })
    .select("*")
    .single();
  if (error) throw toIncomesError(error);
  return mapRow(data as IncomeRow);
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
  assertValid(changes);
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const { supabase, userId } = await requireAuthContext();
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

// ---------- Aggregates ----------

/**
 * Total income of the signed-in user for the calendar month of `now`.
 * Pass `now` explicitly for deterministic results.
 */
export async function getMonthlyIncomeTotal(now: Date = new Date()): Promise<number> {
  const incomes = await getIncomes();
  return totalIncomes(incomesInMonth(incomes, now));
}
