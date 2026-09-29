// Expense data-access layer — the ONLY module allowed to query the
// expenses table. Components talk to these functions, never to
// Supabase directly.
//
// The database speaks snake_case; the app keeps the camelCase domain
// types from @/types/finance. Every function maps rows at the boundary.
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

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import {
  categoryTotals,
  countableExpensesInMonth,
  monthKeyOf,
  sortExpensesByDateDesc,
  totalExpenses,
} from "@/lib/finance-calc";
import type {
  Expense,
  ExpenseInput,
  ExpenseSource,
  ExpenseStatus,
} from "@/types/finance";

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

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `expenses` table. */
type ExpenseRow = {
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
  created_at: string;
  updated_at: string;
};

/** Insert/update payload (subset of columns). */
type ExpensePayload = {
  user_id?: string;
  amount?: number;
  merchant_name?: string | null;
  expense_date?: string;
  category?: string;
  payment_method?: string | null;
  source?: ExpenseSource;
  status?: ExpenseStatus;
  note?: string | null;
};

function mapRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    merchantName: row.merchant_name,
    expenseDate: row.expense_date,
    category: row.category,
    paymentMethod: row.payment_method,
    source: row.source,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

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
  return payload;
}

// ---------- Validation ----------

const VALID_SOURCES: readonly ExpenseSource[] = [
  "web",
  "discord_text",
  "discord_receipt",
];
const VALID_STATUSES: readonly ExpenseStatus[] = [
  "pending",
  "confirmed",
  "cancelled",
];

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(fields: Partial<ExpenseInput>): void {
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new ExpensesError("invalid_input", "amount must be greater than 0");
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
    throw new ExpensesError("not_configured", SUPABASE_NOT_CONFIGURED_MESSAGE);
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new ExpensesError(
      "not_authenticated",
      "Real expense CRUD requires a signed-in user (auth session missing)"
    );
  }

  return { supabase, userId: data.user.id };
}

/** Wraps a PostgREST error as a database (or not-found) ExpensesError. */
function toExpensesError(error: unknown): ExpensesError {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new ExpensesError(
      "not_found",
      "Expense not found (or not owned by the current user)"
    );
  }
  return new ExpensesError("database", describeError(error));
}

// ---------- Public API ----------

/** All own expenses, newest first. Requires a signed-in user. */
export async function getExpenses(): Promise<Expense[]> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw toExpensesError(error);
  return (data as ExpenseRow[]).map(mapRow);
}

/** Inserts one expense for the signed-in user; returns the stored row. */
export async function createExpense(input: ExpenseInput): Promise<Expense> {
  assertValid(input);
  const { supabase, userId } = await requireAuthContext();

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      user_id: userId, // must equal auth.uid() — enforced again by RLS
      amount: input.amount,
      merchant_name: input.merchantName,
      expense_date: input.expenseDate,
      category: input.category,
      payment_method: input.paymentMethod,
      source: input.source,
      status: input.status,
      note: input.note,
    })
    .select("*")
    .single();
  if (error) throw toExpensesError(error);
  return mapRow(data as ExpenseRow);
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

// ---------- Aggregates ----------

/** Dashboard aggregates, computed with the same rules as finance-calc. */
export type ExpenseSummary = {
  /** "YYYY-MM" the totals belong to. */
  month: string;
  /** Confirmed expenses of that calendar month. */
  monthTotal: number;
  /** Confirmed expenses of that month per category, highest first. */
  categoryTotals: { category: string; total: number }[];
  /** Pending expenses (any date — still awaiting confirmation). */
  pendingCount: number;
  pendingAmount: number;
  /** Newest expenses first, capped for the "recent" list. */
  recent: Expense[];
};

/**
 * Summary of the signed-in user's expenses for the calendar month of
 * `now`. Pass `now` explicitly for deterministic results.
 */
export async function getExpenseSummary(
  now: Date = new Date()
): Promise<ExpenseSummary> {
  const expenses = await getExpenses();
  const countable = countableExpensesInMonth(expenses, now);
  const pending = expenses.filter((e) => e.status === "pending");

  return {
    month: monthKeyOf(now),
    monthTotal: totalExpenses(countable),
    categoryTotals: categoryTotals(countable),
    pendingCount: pending.length,
    pendingAmount: totalExpenses(pending),
    recent: sortExpensesByDateDesc(expenses).slice(0, 5),
  };
}
