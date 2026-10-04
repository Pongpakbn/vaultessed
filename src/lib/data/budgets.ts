// Budget data-access layer — the ONLY module allowed to query the
// budgets table. Components talk to these functions, never to
// Supabase directly. Mirrors the other data layers.
//
// The database speaks snake_case (month_start, …); the app keeps the
// camelCase domain types from @/types/finance. Mapping happens here.
//
// Integrity extras from migration 006:
//   • month_start must be the first day of a month (CHECK)
//   • one budget per (user, category, month) — UNIQUE; duplicates map
//     to the "duplicate" error kind with a readable Thai message
//
// getBudgetSummaries computes usage from the signed-in user's
// CONFIRMED expenses of the same month (pending/cancelled excluded).

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAuthContext } from "@/lib/data/auth-context";
import { MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import type {
  Budget,
  BudgetInput,
  BudgetSummary,
  Expense,
} from "@/types/finance";

// ---------- Errors ----------

export type BudgetsErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "not_found"
  | "invalid_input"
  | "duplicate"
  | "database";

export class BudgetsError extends Error {
  readonly kind: BudgetsErrorKind;

  constructor(kind: BudgetsErrorKind, message: string) {
    super(message);
    this.name = "BudgetsError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to BudgetsError. */
export function isBudgetsError(error: unknown): error is BudgetsError {
  return error instanceof BudgetsError;
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `budgets` table. */
type BudgetRow = {
  id: string;
  user_id: string;
  category: string;
  month_start: string;
  amount: number | string;
  created_at: string;
  updated_at: string;
};

/** Insert/update payload (subset of columns). */
type BudgetPayload = {
  user_id?: string;
  category?: string;
  month_start?: string;
  amount?: number;
};

function mapRow(row: BudgetRow): Budget {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    monthStart: row.month_start,
    amount: Number(row.amount),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<BudgetInput>): BudgetPayload {
  const payload: BudgetPayload = {};
  if ("category" in changes) payload.category = changes.category;
  if ("monthStart" in changes) payload.month_start = changes.monthStart;
  if ("amount" in changes) payload.amount = changes.amount;
  return payload;
}

// ---------- Validation ----------

/** True when "YYYY-MM-01" (the DB CHECK requires the month's first day). */
function isFirstOfMonth(monthStart: string): boolean {
  return /^\d{4}-\d{2}-01$/.test(monthStart);
}

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(fields: Partial<BudgetInput>): void {
  if ("category" in fields && !fields.category?.trim()) {
    throw new BudgetsError("invalid_input", "category is required");
  }
  if ("monthStart" in fields && !isFirstOfMonth(fields.monthStart ?? "")) {
    throw new BudgetsError(
      "invalid_input",
      "monthStart must be the first day of a month (YYYY-MM-01)"
    );
  }
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new BudgetsError(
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
    throw new BudgetsError(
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
    throw new BudgetsError(
      "invalid_input",
      "ระบุจำนวนเงินได้ไม่เกิน 2 ตำแหน่งทศนิยม"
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
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new BudgetsError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Real budget CRUD requires a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

/** Wraps a PostgREST error as a typed BudgetsError. */
function toBudgetsError(error: unknown): BudgetsError {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new BudgetsError(
      "not_found",
      "Budget not found (or not owned by the current user)"
    );
  }
  // 23505 = unique_violation → duplicate category in the same month.
  if (code === "23505") {
    return new BudgetsError(
      "duplicate",
      "หมวดหมู่นี้ตั้งงบไว้แล้วในเดือนนี้ — แก้ไขงบที่มีอยู่แทนการสร้างใหม่"
    );
  }
  return new BudgetsError("database", describeError(error));
}

// ---------- Public API ----------

/**
 * One month's budgets for a SPECIFIC user — the server-side scheduled
 * jobs' path. Callers pass the service-role client and a user id
 * resolved from a verified account link (never from a request
 * payload); the browser functions above stay auth/RLS-scoped.
 */
export async function getBudgetsForUser(
  supabase: SupabaseClient,
  userId: string,
  monthStart: string
): Promise<Budget[]> {
  const monthKey = monthStart.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new BudgetsError("invalid_input", "monthStart must be YYYY-MM-01");
  }

  const { data, error } = await supabase
    .from("budgets")
    .select("*")
    .eq("user_id", userId)
    .eq("month_start", `${monthKey}-01`)
    .order("category", { ascending: true });
  if (error) throw toBudgetsError(error);
  return (data as BudgetRow[]).map(mapRow);
}

/**
 * All own budgets for the month of `monthStart` (a "YYYY-MM-01" value).
 * Pass any day of a month; it is normalized to the first.
 */
export async function getBudgets(monthStart: string): Promise<Budget[]> {
  if (!isFirstOfMonth(monthStart)) {
    // Normalize mid-month values to the month's first day.
    const monthKey = monthStart.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      throw new BudgetsError("invalid_input", "monthStart must be YYYY-MM-01");
    }
    monthStart = `${monthKey}-01`;
  }

  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("budgets")
    .select("*")
    .eq("month_start", monthStart)
    .order("category", { ascending: true });
  if (error) throw toBudgetsError(error);
  return (data as BudgetRow[]).map(mapRow);
}

/** Inserts one budget for the signed-in user. */
export async function createBudget(input: BudgetInput): Promise<Budget> {
  assertValid(input);
  const { supabase, userId } = await requireAuthContext();

  const { data, error } = await supabase
    .from("budgets")
    .insert({
      user_id: userId, // must equal auth.uid() — enforced again by RLS
      category: input.category,
      month_start: input.monthStart,
      amount: input.amount,
    })
    .select("*")
    .single();
  if (error) throw toBudgetsError(error);
  return mapRow(data as BudgetRow);
}

/**
 * Updates a budget with only the changed fields, filtered by BOTH id
 * and user ownership. Returns the updated row, or null when there was
 * nothing to change.
 */
export async function updateBudget(
  id: string,
  changes: Partial<BudgetInput>
): Promise<Budget | null> {
  assertValid(changes);
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("budgets")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never update unfiltered
    .select("*")
    .single();
  if (error) throw toBudgetsError(error);
  return mapRow(data as BudgetRow);
}

/**
 * Deletes a budget, filtered by BOTH id and user ownership.
 * Throws not_found when the row does not exist (or is not owned).
 */
export async function deleteBudget(id: string): Promise<void> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("budgets")
    .delete()
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never delete unfiltered
    .select("*");
  if (error) throw toBudgetsError(error);
  if (!data || data.length === 0) {
    throw new BudgetsError(
      "not_found",
      "Budget not found (or not owned by the current user)"
    );
  }
}

// ---------- Aggregates ----------

/** Status thresholds: <70% safe · 70–100% warning · >100% over. */
function statusOf(percentageUsed: number): BudgetSummary["status"] {
  if (percentageUsed > 100) return "over";
  if (percentageUsed >= 70) return "warning";
  return "safe";
}

/** Minimal expense shape the summary math reads. */
type SpendRow = Pick<Expense, "category" | "amount" | "status" | "expenseDate">;

/**
 * Pure per-category budget health for the month of `monthStart`:
 * confirmed spend per category → remaining / percentage / status.
 * Categories with a budget but no spending still appear (spent = 0).
 * Callers that already hold the rows (the dashboard's snapshot) pass
 * them in instead of re-fetching.
 */
export function computeBudgetSummaries(
  budgets: Budget[],
  expenses: SpendRow[],
  monthStart: string
): BudgetSummary[] {
  const monthKey = monthStart.slice(0, 7);
  const spentByCategory = new Map<string, number>();
  for (const expense of expenses) {
    if (
      expense.status === "confirmed" &&
      expense.expenseDate.slice(0, 7) === monthKey
    ) {
      spentByCategory.set(
        expense.category,
        (spentByCategory.get(expense.category) ?? 0) + expense.amount
      );
    }
  }

  return budgets.map((budget) => {
    const spentAmount = spentByCategory.get(budget.category) ?? 0;
    const percentageUsed =
      budget.amount > 0 ? (spentAmount / budget.amount) * 100 : 0;
    return {
      category: budget.category,
      budgetAmount: budget.amount,
      spentAmount,
      remainingAmount: budget.amount - spentAmount,
      percentageUsed,
      status: statusOf(percentageUsed),
    };
  });
}

/** First day of the month AFTER the given "YYYY-MM-01" (Dec → Jan). */
function nextMonthStart(monthStart: string): string {
  const [year, month] = monthStart.split("-").map(Number);
  // month is 1-based here, so its value IS next month's 0-based index.
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

/**
 * The month's CONFIRMED expenses straight from the database — month
 * window and status filtered in PostgREST, only the columns the
 * summary math reads. Replaces the old full-history getExpenses()
 * pull whose cost grew with the account.
 */
async function fetchConfirmedMonthSpend(
  monthStart: string
): Promise<SpendRow[]> {
  const { supabase } = await requireAuthContext();
  const from = `${monthStart.slice(0, 7)}-01`;
  const { data, error } = await supabase
    .from("expenses")
    .select("category, amount, status, expense_date")
    .eq("status", "confirmed")
    .gte("expense_date", from)
    .lt("expense_date", nextMonthStart(from));
  if (error) throw toBudgetsError(error);
  const rows = (data ?? []) as {
    category: string;
    amount: number | string;
    status: string;
    expense_date: string;
  }[];
  return rows.map((row) => ({
    category: row.category,
    amount: Number(row.amount),
    status: row.status as Expense["status"],
    expenseDate: row.expense_date,
  }));
}

/**
 * Per-category budget health for the month of `monthStart`
 * (see computeBudgetSummaries): one budgets fetch + one month-scoped
 * expenses fetch.
 */
export async function getBudgetSummaries(
  monthStart: string
): Promise<BudgetSummary[]> {
  return (await getBudgetsWithSummaries(monthStart)).summaries;
}

/**
 * The month's budgets together with their summaries — the /budgets
 * screen's single load. Budgets are fetched ONCE (the old
 * getBudgets + getBudgetSummaries pair read the table twice).
 */
export async function getBudgetsWithSummaries(
  monthStart: string
): Promise<{ budgets: Budget[]; summaries: BudgetSummary[] }> {
  const budgets = await getBudgets(monthStart);
  const summaries =
    budgets.length === 0
      ? []
      : computeBudgetSummaries(
          budgets,
          await fetchConfirmedMonthSpend(monthStart),
          monthStart
        );
  return { budgets, summaries };
}
