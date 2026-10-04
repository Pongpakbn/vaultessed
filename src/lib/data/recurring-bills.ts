// Recurring-bill data-access layer — the ONLY module allowed to query
// the recurring_bills table. Components talk to these functions, never
// to Supabase directly. Mirrors the expenses/incomes data layers.
//
// The database speaks snake_case (due_day, is_active, …); the app
// keeps the camelCase domain types from @/types/finance. Mapping
// happens only here.
//
// Auth model (mirrors the RLS policies in supabase/migrations/005):
//   • not configured      → RecurringBillsError "not_configured"
//   • no signed-in user   → RecurringBillsError "not_authenticated"
//   • row not found / not owned → RecurringBillsError "not_found"
//   • anything else       → RecurringBillsError "database"

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAuthContext } from "@/lib/data/auth-context";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import { upcomingBills, type UpcomingBill } from "@/lib/finance-calc";
import { MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import type { BillInput, RecurringBill } from "@/types/finance";

// ---------- Errors ----------

export type RecurringBillsErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "not_found"
  | "invalid_input"
  | "database";

export class RecurringBillsError extends Error {
  readonly kind: RecurringBillsErrorKind;

  constructor(kind: RecurringBillsErrorKind, message: string) {
    super(message);
    this.name = "RecurringBillsError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to RecurringBillsError. */
export function isRecurringBillsError(
  error: unknown
): error is RecurringBillsError {
  return error instanceof RecurringBillsError;
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `recurring_bills` table. */
type RecurringBillRow = {
  id: string;
  user_id: string;
  name: string;
  amount: number | string;
  due_day: number;
  category: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

/** Insert/update payload (subset of columns). */
type RecurringBillPayload = {
  user_id?: string;
  name?: string;
  amount?: number;
  due_day?: number;
  category?: string;
  is_active?: boolean;
};

function mapRow(row: RecurringBillRow): RecurringBill {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    amount: Number(row.amount),
    dueDay: row.due_day,
    category: row.category,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<BillInput>): RecurringBillPayload {
  const payload: RecurringBillPayload = {};
  if ("name" in changes) payload.name = changes.name;
  if ("amount" in changes) payload.amount = changes.amount;
  if ("dueDay" in changes) payload.due_day = changes.dueDay;
  if ("category" in changes) payload.category = changes.category;
  if ("isActive" in changes) payload.is_active = changes.isActive;
  return payload;
}

// ---------- Validation ----------

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(fields: Partial<BillInput>): void {
  if ("name" in fields && !fields.name?.trim()) {
    throw new RecurringBillsError("invalid_input", "name is required");
  }
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new RecurringBillsError(
      "invalid_input",
      "amount must be greater than 0"
    );
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    fields.amount > MAX_TRANSACTION_AMOUNT
  ) {
    throw new RecurringBillsError(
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
    throw new RecurringBillsError(
      "invalid_input",
      "ระบุจำนวนเงินได้ไม่เกิน 2 ตำแหน่งทศนิยม"
    );
  }
  if (
    "dueDay" in fields &&
    (typeof fields.dueDay !== "number" ||
      !Number.isInteger(fields.dueDay) ||
      fields.dueDay < 1 ||
      fields.dueDay > 31)
  ) {
    throw new RecurringBillsError(
      "invalid_input",
      "dueDay must be an integer between 1 and 31"
    );
  }
  if ("category" in fields && !fields.category?.trim()) {
    throw new RecurringBillsError("invalid_input", "category is required");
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
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new RecurringBillsError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Real recurring-bill CRUD requires a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

/** Wraps a PostgREST error as a database (or not-found) error. */
function toRecurringBillsError(error: unknown): RecurringBillsError {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new RecurringBillsError(
      "not_found",
      "Recurring bill not found (or not owned by the current user)"
    );
  }
  return new RecurringBillsError("database", describeError(error));
}

// ---------- Public API ----------

/** All own recurring bills, ordered by due day then name. */
export async function getRecurringBills(): Promise<RecurringBill[]> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("recurring_bills")
    .select("*")
    .order("due_day", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw toRecurringBillsError(error);
  return (data as RecurringBillRow[]).map(mapRow);
}

/** Inserts one recurring bill for the signed-in user. */
export async function createRecurringBill(
  input: BillInput
): Promise<RecurringBill> {
  assertValid(input);
  const { supabase, userId } = await requireAuthContext();

  const { data, error } = await supabase
    .from("recurring_bills")
    .insert({
      user_id: userId, // must equal auth.uid() — enforced again by RLS
      name: input.name,
      amount: input.amount,
      due_day: input.dueDay,
      category: input.category,
      is_active: input.isActive,
    })
    .select("*")
    .single();
  if (error) throw toRecurringBillsError(error);
  return mapRow(data as RecurringBillRow);
}

/**
 * Updates a recurring bill with only the changed fields, filtered by
 * BOTH id and user ownership. Returns the updated row, or null when
 * there was nothing to change.
 */
export async function updateRecurringBill(
  id: string,
  changes: Partial<BillInput>
): Promise<RecurringBill | null> {
  assertValid(changes);
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("recurring_bills")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never update unfiltered
    .select("*")
    .single();
  if (error) throw toRecurringBillsError(error);
  return mapRow(data as RecurringBillRow);
}

/**
 * Toggles a bill's active flag — same ownership-filtered update as
 * updateRecurringBill (RLS re-checks auth.uid() = user_id).
 */
export async function toggleRecurringBill(
  id: string,
  isActive: boolean
): Promise<RecurringBill> {
  const updated = await updateRecurringBill(id, { isActive });
  if (!updated) {
    throw new RecurringBillsError("invalid_input", "Nothing to toggle");
  }
  return updated;
}

/**
 * Deletes a recurring bill, filtered by BOTH id and user ownership.
 * Throws not_found when the row does not exist (or is not owned).
 */
export async function deleteRecurringBill(id: string): Promise<void> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("recurring_bills")
    .delete()
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never delete unfiltered
    .select("*");
  if (error) throw toRecurringBillsError(error);
  if (!data || data.length === 0) {
    throw new RecurringBillsError(
      "not_found",
      "Recurring bill not found (or not owned by the current user)"
    );
  }
}

// ---------- Aggregates ----------

/**
 * Active bills sorted by how soon they are due (limit items), computed
 * with the shared finance-calc rules:
 *   • due day still ahead this month → this month
 *   • due day already passed → next month's occurrence
 *   • months without day 29/30/31 → clamped to the month's last day
 * Pass `now` explicitly for deterministic results.
 */
export async function getUpcomingBills(
  now: Date = new Date(),
  limit = 4
): Promise<UpcomingBill[]> {
  const bills = await getRecurringBills();
  return upcomingBills(bills, now, limit);
}
