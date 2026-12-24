// Expense data-access layer — the ONLY module the UI uses for expenses. It calls the Hono API (src/server), which runs
// every query as the signed-in user in one database transaction. Components never talk to the database directly.
//
// Error model (unchanged for the screens):
//   • no signed-in user   → ExpensesError "not_authenticated"
//   • row not found / not
//     owned by the caller → ExpensesError "not_found"
//   • bad input           → ExpensesError "invalid_input"
//   • anything else       → ExpensesError "database"

import { api, ApiError, toApiError } from "@/lib/api-client";
import { accountWriteError } from "@/lib/account-kinds";
import { assertValidExpenseInput, ExpensesError, toExpensesError } from "@/lib/data/expenses-core";
import { describeError } from "@/lib/supabase/env";
import type { ExpenseScope } from "@/lib/finance-calc";
import type { Expense, ExpenseInput } from "@/types/finance";

export { ExpensesError, isExpensesError, type ExpensesErrorKind } from "@/lib/data/expenses-core";

/** Turns an API failure into the ExpensesError the screens already handle. */
export function toExpensesFailure(error: unknown): unknown {
  if (!(error instanceof ApiError)) return new ExpensesError("database", describeError(error));
  if (error.status === 401) return new ExpensesError("not_authenticated", "Real expense CRUD requires a signed-in user (auth session missing)");
  if (error.status === 404) return new ExpensesError("not_found", error.message);
  const dbError = { code: error.pgCode, message: error.message };
  const account = accountWriteError(dbError);
  if (account) return new ExpensesError("invalid_input", account);
  if (error.code === "BAD_REQUEST" && !error.pgCode) return new ExpensesError("invalid_input", error.message);
  return toExpensesError(dbError);
}

async function guard<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (error) { throw toExpensesFailure(error); }
}

// ---------- Public API ----------

/** Own expenses in `scope` (one month, or every pending row), newest first. Requires a signed-in user. */
export async function getExpenses(scope: ExpenseScope | "all"): Promise<Expense[]> {
  return guard(async () => {
    const res = await api.expenses.$get({ query: { scope } });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Expense[];
  });
}

/** Own expenses dated from `from` to `to` inclusive (YYYY-MM-DD), newest first. For screens that only look at a few weeks. */
export async function getExpensesBetween(from: string, to: string): Promise<Expense[]> {
  return guard(async () => {
    const res = await api.expenses.$get({ query: { from, to } });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Expense[];
  });
}

/** Inserts one expense for the signed-in user (with its account in the same transaction when given); returns the stored row. */
export async function createExpense(input: ExpenseInput): Promise<Expense> {
  assertValidExpenseInput(input);
  return guard(async () => {
    const res = await api.expenses.$post({ json: toJson(input) });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Expense;
  });
}

/** Updates an expense with only the changed fields. Returns the updated row, or null when there was nothing to change. */
export async function updateExpense(id: string, changes: Partial<ExpenseInput>): Promise<Expense | null> {
  assertValidExpenseInput(changes);
  const { accountId: _account, aiConfidence: _confidence, balanceTreatment: _treatment, ...patch } = changes;
  void _account; void _confidence; void _treatment;
  if (!Object.keys(patch).length) return null;
  return guard(async () => {
    const res = await api.expenses[":id"].$patch({ param: { id }, json: toJson(patch) });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Expense | null;
  });
}

/** Deletes an expense. Throws not_found when it does not exist (or is not the caller's). */
export async function deleteExpense(id: string): Promise<void> {
  return guard(async () => {
    const res = await api.expenses[":id"].$delete({ param: { id } });
    if (!res.ok) throw await toApiError(res);
  });
}

/** The API takes plain JSON: drop undefined so absent fields stay absent. */
const toJson = <T extends object>(value: T) => JSON.parse(JSON.stringify(value)) as never;
