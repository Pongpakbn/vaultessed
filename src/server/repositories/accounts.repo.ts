import { sql, type SQL } from "drizzle-orm";

import { AppError } from "../../domain/errors";
import type { AccountDetailsIn, TransferIn } from "../../domain/schemas/accounts";
import type { AccountTransfer, FinancialAccount } from "../../types/finance";
import type { Db } from "../db/client";
import { toAppError } from "../db/pg-error";
import { rows } from "../db/user-scope";
import { mapAccountRow, mapTransferRow, type AccountRow, type TransferRow } from "../mappers/accounts";

// Accounts, transfers, per-entry analysis, refunds and category rules. The writes that span tables are RPC functions
// (supabase/migrations); named arguments keep each call readable and independent of parameter order.

const uuid = (v: string | null | undefined) => sql`${v ?? null}::uuid`;
const uuidArray = (ids: string[]) => sql`array[${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}]::uuid[]`;
const call = async <T = unknown>(tx: Db, name: string, args: SQL): Promise<T> => (await rows<{ r: T }>(tx, sql`select ${sql.raw(`public.${name}`)}(${args}) as r`))[0]?.r;
const set = (entries: [string, unknown][]): SQL => sql.join(entries.map(([column, value]) => sql`${sql.raw(column)} = ${value}`), sql`, `);

/** Runs `fn` in a savepoint so a failure (e.g. a column an older database lacks) does not abort the surrounding transaction. */
async function attempt<T>(tx: Db, fn: (s: Db) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try { return { ok: true, value: await tx.transaction((s) => fn(s as unknown as Db)) }; } catch (error) { return { ok: false, error: toAppError(error) }; }
}
const missingColumn = (error: unknown) => error instanceof AppError && error.pgCode === "42703";
const migration = (token: string) => new AppError("MIGRATION_MISSING", 503, token, "42703");

// ---------- accounts ----------

export async function listAccounts(tx: Db, userId: string): Promise<FinancialAccount[]> {
  return (await rows<{ r: AccountRow }>(tx, sql`select to_jsonb(a) as r from public.financial_accounts a where user_id = ${userId} order by id`)).map((x) => mapAccountRow(x.r));
}

const detailColumns = (d: AccountDetailsIn): [string, unknown][] => [["kind", d.kind], ["institution", d.institution || null], ["number_last4", d.numberLast4 || null]];
// Cycle days belong to credit cards only; any other kind clears them.
const cycleColumns = (d: AccountDetailsIn): [string, unknown][] => [["statement_day", d.kind === "credit_card" ? d.statementDay ?? null : null], ["due_day", d.kind === "credit_card" ? d.dueDay ?? null : null]];

export async function createAccount(tx: Db, userId: string, d: AccountDetailsIn): Promise<void> {
  const insert = (s: Db, columns: [string, unknown][]) => rows(s, sql`insert into public.financial_accounts (${sql.raw(columns.map(([c]) => c).join(", "))}) values (${sql.join(columns.map(([, v]) => sql`${v}`), sql`, `)})`);
  const base: [string, unknown][] = [["user_id", userId], ["name", d.name]];
  let result = await attempt(tx, (s) => insert(s, [...base, ...detailColumns(d), ...cycleColumns(d)]));
  if (!result.ok && missingColumn(result.error)) {
    // Before 047 the cycle days have no column: retry without them unless the user typed some.
    if (cycleColumns(d).some(([, v]) => v != null)) throw migration("needs_047");
    result = await attempt(tx, (s) => insert(s, [...base, ...detailColumns(d)]));
  }
  if (!result.ok && missingColumn(result.error)) {
    // Before 041 only a name can be stored: refuse rather than silently drop what the user typed.
    if (d.institution || d.numberLast4 || d.kind !== "other") throw migration("needs_041");
    result = await attempt(tx, (s) => insert(s, base));
  }
  if (!result.ok) throw result.error;
}

export async function updateAccount(tx: Db, userId: string, id: string, d: AccountDetailsIn): Promise<void> {
  const update = (s: Db, columns: [string, unknown][]) => rows<{ id: string }>(s, sql`update public.financial_accounts set ${set(columns)} where id = ${id} and user_id = ${userId} returning id`);
  const base: [string, unknown][] = [["name", d.name]];
  let result = await attempt(tx, (s) => update(s, [...base, ...detailColumns(d), ...cycleColumns(d)]));
  if (!result.ok && missingColumn(result.error)) {
    if (cycleColumns(d).some(([, v]) => v != null)) throw migration("needs_047");
    result = await attempt(tx, (s) => update(s, [...base, ...detailColumns(d)]));
  }
  if (!result.ok) throw result.error;
  if (!result.value.length) throw AppError.notFound("ไม่พบบัญชีนี้");
}

export async function setOpeningBalance(tx: Db, userId: string, id: string, balance: number | null, date: string | null): Promise<void> {
  const updated = await rows<{ id: string }>(tx, sql`update public.financial_accounts set opening_balance = ${balance}, opening_balance_date = ${balance === null ? null : date} where id = ${id} and user_id = ${userId} returning id`);
  if (!updated.length) throw AppError.notFound("ไม่พบบัญชีนี้");
}

export async function restoreAccount(tx: Db, userId: string, id: string): Promise<void> {
  const updated = await rows<{ id: string }>(tx, sql`update public.financial_accounts set archived_at = null where id = ${id} and user_id = ${userId} returning id`);
  if (!updated.length) throw AppError.notFound("ไม่พบบัญชีนี้");
}

/** Deletes an unused account, or hides one that has history. */
export async function removeAccount(tx: Db, id: string): Promise<"deleted" | "archived"> {
  return (await call<string>(tx, "remove_financial_account", sql`p_id => ${uuid(id)}`)) === "archived" ? "archived" : "deleted";
}
export const setDefaultAccount = (tx: Db, id: string) => call(tx, "set_default_account", sql`p_id => ${uuid(id)}`).then(() => undefined);

// ---------- transfers ----------

export async function listTransfers(tx: Db, userId: string): Promise<AccountTransfer[]> {
  return (await rows<{ r: TransferRow }>(tx, sql`select to_jsonb(t) as r from public.account_transfers t where user_id = ${userId} order by transfer_date desc, id asc`)).map((x) => mapTransferRow(x.r));
}
export const recordTransfer = (tx: Db, t: TransferIn) =>
  call(tx, "record_account_transfer", sql`p_from => ${uuid(t.from)}, p_to => ${uuid(t.to)}, p_amount => ${t.amount}::numeric, p_date => ${t.date}::date, p_expense_id => ${uuid(t.expenseId)}, p_income_id => ${uuid(t.incomeId)}`).then(() => undefined);
export const linkTransferLeg = (tx: Db, transferId: string, direction: string, recordId: string) =>
  call(tx, "link_transfer_leg", sql`p_transfer_id => ${uuid(transferId)}, p_direction => ${direction}, p_record_id => ${uuid(recordId)}`).then(() => undefined);
export const removeTransfer = (tx: Db, id: string) => call(tx, "remove_account_transfer", sql`p_id => ${uuid(id)}`).then(() => undefined);

/** Links every pair or none. */
export async function linkTransferPairs(tx: Db, pairs: (TransferIn & { expenseId: string | null; incomeId: string | null })[]): Promise<number> {
  const json = JSON.stringify(pairs.map((p) => ({ from: p.from, to: p.to, amount: p.amount, date: p.date, expense_id: p.expenseId, income_id: p.incomeId })));
  return Number(await call(tx, "link_transfer_pairs", sql`p_pairs => ${json}::jsonb`));
}
export const dismissTransferMatch = (tx: Db, expenseId: string | null, incomeId: string | null) =>
  call(tx, "dismiss_transfer_match", sql`p_expense_id => ${uuid(expenseId)}, p_income_id => ${uuid(incomeId)}`).then(() => undefined);
export const clearTransferDismissals = async (tx: Db) => Number(await call(tx, "clear_transfer_match_dismissals", sql``));

/** What the transfer suggestions need besides the entries: expenses that pay a bill or installment, and rejected suggestions. */
export async function transferMatchData(tx: Db, userId: string) {
  const paid = new Set<string>();
  for (const table of ["bill_payments", "installment_payments"]) {
    for (const r of await rows<{ expense_id: string }>(tx, sql`select expense_id from ${sql.raw(`public.${table}`)} where user_id = ${userId}`)) paid.add(r.expense_id);
  }
  const dismissals = await attempt(tx, (s) => rows<{ expense_id: string | null; income_id: string | null }>(s, sql`select expense_id, income_id from public.transfer_match_dismissals where user_id = ${userId} order by id`));
  if (!dismissals.ok && !(dismissals.error instanceof AppError && dismissals.error.code === "MIGRATION_MISSING")) throw dismissals.error;
  return {
    paidExpenseIds: [...paid],
    dismissals: dismissals.ok ? dismissals.value.map((r) => ({ expenseId: r.expense_id, incomeId: r.income_id })) : [],
    dismissalsAvailable: dismissals.ok,
  };
}

// ---------- analysis, refunds, rules ----------

export const saveAnalysis = (tx: Db, direction: string, id: string, category: string | null, accountId: string | null, balanceTreatment: string | null) =>
  call(tx, "save_transaction_analysis", sql`p_direction => ${direction}, p_id => ${uuid(id)}, p_category => ${category}, p_account_id => ${uuid(accountId)}, p_balance_treatment => ${balanceTreatment}`).then(() => undefined);
export const bulkSetAccount = async (tx: Db, direction: string, ids: string[], accountId: string | null) =>
  Number(await call(tx, "bulk_set_account", sql`p_direction => ${direction}, p_ids => ${uuidArray(ids)}, p_account_id => ${uuid(accountId)}`));
export const bulkCategorize = async (tx: Db, direction: string, ids: string[], category: string, remember: boolean) =>
  Number(await call(tx, "bulk_categorize", sql`p_direction => ${direction}, p_ids => ${uuidArray(ids)}, p_category => ${category}, p_remember => ${remember}`));
export const recordRefund = (tx: Db, input: { expenseId: string; incomeId?: string | null; amount?: number | null; date?: string | null }) =>
  call(tx, "record_refund", sql`p_expense_id => ${uuid(input.expenseId)}, p_income_id => ${uuid(input.incomeId)}, p_amount => ${input.amount ?? null}::numeric, p_date => ${input.date ?? null}::date`).then(() => undefined);
export const clearRefundLink = (tx: Db, incomeId: string) => call(tx, "clear_refund_link", sql`p_income_id => ${uuid(incomeId)}`).then(() => undefined);
export const removeCategoryRule = (tx: Db, id: string) => call(tx, "remove_category_rule", sql`p_id => ${uuid(id)}`).then(() => undefined);
export async function listCategoryRules(tx: Db, userId: string) {
  return (await rows<{ r: { id: string; direction: "expense" | "income"; match_text: string; category: string } }>(tx, sql`select jsonb_build_object('id', id, 'direction', direction, 'match_text', match_text, 'category', category) as r from public.category_rules where user_id = ${userId} order by id`)).map((x) => x.r);
}
