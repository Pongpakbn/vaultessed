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

import { getExpenses, getExpensesBetween } from "./expenses";
import { getIncomes, getIncomesBetween } from "./incomes";
import { getPaydayCycleRange, isDateInCycle } from "../payday-cycle";
import { expenseCategory, isInternalTransfer, isRefund } from "../transaction-analysis";

import { api, ApiError, toApiError } from "@/lib/api-client";
import { MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import type {
  Budget,
  BudgetInput,
  BudgetSummary,
  Expense,
  Income,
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
      "The amount is too high (up to 10,000,000 baht)"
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
      "Amounts can have up to 2 decimal places"
    );
  }
}

// ---------- API errors ----------

/** Converts a failed API call into BudgetsError. */
async function call<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (error) {
    if (!(error instanceof ApiError)) throw new BudgetsError("database", error instanceof Error ? error.message : "request failed");
    if (error.status === 401) throw new BudgetsError("not_authenticated", "Real budget CRUD requires a signed-in user (auth session missing)");
    if (error.status === 404) throw new BudgetsError("not_found", "Budget not found (or not owned by the current user)");
    // 23505 = unique_violation → duplicate category in the same month.
    if (error.status === 409 || error.pgCode === "23505") throw new BudgetsError("duplicate", "This category already has a budget this month. Edit that one instead of creating another");
    throw new BudgetsError(error.status === 400 && !error.pgCode ? "invalid_input" : "database", error.message);
  }
}
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

// ---------- Public API ----------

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
  return call(async () => (await (await ok(await api.budgets.$get({ query: { month: monthStart } }))).json()) as Budget[]);
}

/** Inserts one budget for the signed-in user. */
export async function createBudget(input: BudgetInput): Promise<Budget> {
  assertValid(input);
  return call(async () => (await (await ok(await api.budgets.$post({ json: { category: input.category, monthStart: input.monthStart, amount: input.amount } }))).json()) as Budget);
}

/** Copy missing categories only; the RPC writes the whole copy atomically. */
export async function copyPreviousMonthBudgets(monthStart: string): Promise<number> {
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(monthStart)) throw new BudgetsError("invalid_input", "The target month is not valid");
  return call(async () => (await (await ok(await api.budgets["copy-previous"].$post({ json: { month: monthStart } }))).json()).count);
}

/** Updates a budget with only the changed fields. Returns the updated row, or null when there was nothing to change. */
export async function updateBudget(id: string, changes: Partial<BudgetInput>): Promise<Budget | null> {
  assertValid(changes);
  const json: Partial<BudgetInput> = {};
  if ("category" in changes) json.category = changes.category;
  if ("monthStart" in changes) json.monthStart = changes.monthStart;
  if ("amount" in changes) json.amount = changes.amount;
  if (Object.keys(json).length === 0) return null;
  return call(async () => (await (await ok(await api.budgets[":id"].$patch({ param: { id }, json }))).json()) as Budget | null);
}

/** Deletes a budget. Throws not_found when the row does not exist (or is not owned). */
export async function deleteBudget(id: string): Promise<void> {
  await call(async () => { await ok(await api.budgets[":id"].$delete({ param: { id } })); });
}

// ---------- Aggregates ----------

/** Minimal expense shape the summary math reads. */
type SpendRow = Pick<Expense, "category" | "amount" | "status" | "expenseDate"> & Partial<Pick<Expense, "analysis">>;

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
  monthStart: string,
  incomes: Income[] = [],
  /** Payday of the month (Settings): spending is counted over the payday cycle instead of the calendar month. */
  incomeDay: number | null = null
): BudgetSummary[] {
  const cycle = getPaydayCycleRange(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), incomeDay);
  const spentByCategory = new Map<string, number>();
  for (const expense of expenses) {
    if (
      expense.status === "confirmed" &&
      !isInternalTransfer(expense) &&
      isDateInCycle(expense.expenseDate, cycle)
    ) {
      spentByCategory.set(
        expenseCategory(expense),
        (spentByCategory.get(expenseCategory(expense)) ?? 0) + Math.round(expense.amount * 100)
      );
    }
  }
  for (const refund of incomes.filter(i => isRefund(i) && isDateInCycle(i.incomeDate, cycle))) {
    const category = refund.analysis?.refundCategory ?? "อื่น ๆ";
    spentByCategory.set(category, (spentByCategory.get(category) ?? 0) - Math.round(refund.amount * 100));
  }

  return budgets.map((budget) => {
    const spentAmount = (spentByCategory.get(budget.category) ?? 0) / 100;
    const percentageUsed =
      budget.amount > 0 ? (spentAmount / budget.amount) * 100 : 0;
    return {
      category: budget.category,
      budgetAmount: budget.amount,
      spentAmount,
      remainingAmount: budget.amount - spentAmount,
      percentageUsed,
    };
  });
}

/**
 * The month's CONFIRMED expenses straight from the database — month
 * window and status filtered in PostgREST, only the columns the
 * summary math reads. Replaces the old full-history getExpenses()
 * pull whose cost grew with the account.
 */
/**
 * Per-category budget health for the month of `monthStart`
 * (see computeBudgetSummaries): one budgets fetch + one month-scoped
 * expenses fetch.
 */
export async function getBudgetSummaries(
  monthStart: string,
  incomeDay: number | null = null
): Promise<BudgetSummary[]> {
  return (await getBudgetsWithSummaries(monthStart, incomeDay)).summaries;
}

/**
 * The month's budgets together with their summaries — the /budgets
 * screen's single load. Budgets are fetched ONCE (the old
 * getBudgets + getBudgetSummaries pair read the table twice).
 */
export async function getBudgetsWithSummaries(
  monthStart: string,
  incomeDay: number | null = null
): Promise<{ budgets: Budget[]; summaries: BudgetSummary[] }> {
  // One request per table for the cycle's own dates; the calendar month keeps the month-scoped reads.
  const cycle = getPaydayCycleRange(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), incomeDay);
  const usesCycle = incomeDay !== null && incomeDay > 1;
  // All three at once: waiting for the budgets first made the page a full round trip slower.
  const [budgets, expenses, incomes] = await Promise.all([
    getBudgets(monthStart),
    usesCycle ? getExpensesBetween(cycle.start, cycle.end) : getExpenses(monthStart as `${number}-${number}-01`),
    usesCycle ? getIncomesBetween(cycle.start, cycle.end) : getIncomes(monthStart),
  ]);
  return { budgets, summaries: computeBudgetSummaries(budgets, expenses, monthStart, incomes, incomeDay) };
}
