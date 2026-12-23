// Income data-access layer — the ONLY module the UI uses for incomes. Mirrors @/lib/data/expenses: calls the Hono API,
// which runs every query as the signed-in user in one database transaction.
//
// `source` is the recording channel — set here ("web") rather than taken from a form.

import { api, ApiError, toApiError } from "@/lib/api-client";
import { accountWriteError } from "@/lib/account-kinds";
import { assertValidIncomeInput, IncomesError, isIncomesError, toIncomesError } from "@/lib/data/incomes-core";
import { describeError } from "@/lib/supabase/env";
import type { Income, IncomeInput } from "@/types/finance";

// The error type lives in incomes-core — re-exported so existing consumers keep their imports.
export { IncomesError, isIncomesError };

/** Turns an API failure into the IncomesError the screens already handle. */
function toIncomesFailure(error: unknown): unknown {
  if (!(error instanceof ApiError)) return new IncomesError("database", describeError(error));
  if (error.status === 401) return new IncomesError("not_authenticated", "Real income CRUD requires a signed-in user (auth session missing)");
  if (error.status === 404) return new IncomesError("not_found", error.message);
  const dbError = { code: error.pgCode, message: error.message };
  const account = accountWriteError(dbError);
  if (account) return new IncomesError("invalid_input", account);
  if (error.code === "BAD_REQUEST" && !error.pgCode) return new IncomesError("invalid_input", error.message);
  return toIncomesError(dbError);
}

async function guard<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (error) { throw toIncomesFailure(error); }
}

/** The API takes plain JSON: drop undefined so absent fields stay absent. */
const toJson = <T extends object>(value: T) => JSON.parse(JSON.stringify(value)) as never;

/** Own incomes (one month when `monthStart` is given), newest first. Requires a signed-in user. */
export async function getIncomes(monthStart?: string): Promise<Income[]> {
  return guard(async () => {
    const res = await api.incomes.$get({ query: monthStart ? { month: monthStart } : {} });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Income[];
  });
}

/** Own incomes dated from `from` to `to` inclusive (YYYY-MM-DD), newest first. For one payday cycle. */
export async function getIncomesBetween(from: string, to: string): Promise<Income[]> {
  return guard(async () => {
    const res = await api.incomes.$get({ query: { from, to } });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Income[];
  });
}

/** Inserts one income for the signed-in user (`source` is the channel and is set here — never from a form). */
export async function createIncome(input: IncomeInput): Promise<Income> {
  assertValidIncomeInput(input);
  return guard(async () => {
    const res = await api.incomes.$post({ json: toJson({ ...input, source: "web" }) });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Income;
  });
}

/** Updates an income with only the changed fields. Returns the updated row, or null when there was nothing to change. */
export async function updateIncome(id: string, changes: Partial<IncomeInput>): Promise<Income | null> {
  assertValidIncomeInput(changes);
  const { accountId: _account, ...patch } = changes;
  void _account;
  if (!Object.keys(patch).length) return null;
  return guard(async () => {
    const res = await api.incomes[":id"].$patch({ param: { id }, json: toJson(patch) });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as unknown as Income | null;
  });
}

/** Deletes an income. Throws not_found when it does not exist (or is not the caller's). */
export async function deleteIncome(id: string): Promise<void> {
  return guard(async () => {
    const res = await api.incomes[":id"].$delete({ param: { id } });
    if (!res.ok) throw await toApiError(res);
  });
}
