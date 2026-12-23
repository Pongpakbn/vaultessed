import { sql } from "drizzle-orm";

import { statementRowId } from "../../domain/finance/statement-id";
import type { StatementImport } from "../../domain/schemas/transactions";
import { MAX_MERCHANT_LENGTH, MAX_NOTE_LENGTH } from "../../lib/constants";
import { BANKS } from "../../lib/statements/types";
import type { Db } from "../db/client";
import { list, rows } from "../db/user-scope";
import { toAppError } from "../db/pg-error";

const chunk = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

type Item = { row: StatementImport["rows"][number]; id: string };

function originOf({ row }: Item, fingerprint: string, bank: StatementImport["bank"]) {
  return JSON.stringify({
    version: 1, bank, fingerprint, row_key: row.key, page: row.page, date: row.date, description: row.description, amount: row.amount,
    direction: row.direction, balance: row.balance, raw_text: row.rawText, ...(row.occurredAt ? { occurred_at: row.occurredAt } : {}),
  });
}

/**
 * Saves a whole statement in the caller's transaction: all rows or none. Rows whose id already exists (an earlier import, in
 * either table) are reported as duplicates and left alone; `on conflict do nothing` keeps a concurrent retry from failing.
 * The database's own guards (migration 031) still validate each statement record.
 */
export async function importStatement(tx: Db, userId: string, input: StatementImport): Promise<{ key: string; outcome: "saved" | "duplicate" }[]> {
  const { fingerprint, bank, rows: statementRows, accountId } = input;
  const items: Item[] = await Promise.all(statementRows.map(async (row) => ({ row, id: await statementRowId(userId, fingerprint, row.key, bank) })));

  const existing = new Set<string>();
  for (const group of chunk(items.map((i) => i.id), 500)) {
    for (const table of ["expenses", "incomes"] as const) {
      for (const r of await rows<{ id: string }>(tx, sql`select id from ${sql.raw(`public.${table}`)} where user_id = ${userId} and id in ${list(group)}`)) existing.add(r.id);
    }
  }

  const saved = new Set<string>();
  const label = BANKS[bank].label, source = BANKS[bank].source;
  const note = (i: Item) => `${label} Statement · ${i.row.description}`.slice(0, MAX_NOTE_LENGTH);
  for (const group of chunk(items.filter((i) => !existing.has(i.id)), 200)) {
    const expenses = group.filter((i) => i.row.direction === "expense");
    const incomes = group.filter((i) => i.row.direction === "income");
    if (expenses.length) {
      const values = sql.join(expenses.map((i) => sql`(${i.id}::uuid, ${userId}::uuid, ${i.row.amount}, ${source}, ${note(i)}, ${originOf(i, fingerprint, bank)}::jsonb, ${i.row.date}::date, ${i.row.description.slice(0, MAX_MERCHANT_LENGTH)}, ${i.row.category}, 'confirmed', 'โอนเงิน')`), sql`, `);
      for (const r of await rows<{ id: string }>(tx, sql`insert into public.expenses (id, user_id, amount, source, note, statement_origin, expense_date, merchant_name, category, status, payment_method) values ${values} on conflict (id) do nothing returning id`)) saved.add(r.id);
    }
    if (incomes.length) {
      const values = sql.join(incomes.map((i) => sql`(${i.id}::uuid, ${userId}::uuid, ${i.row.amount}, ${source}, ${note(i)}, ${originOf(i, fingerprint, bank)}::jsonb, ${i.row.date}::date, ${i.row.category})`), sql`, `);
      for (const r of await rows<{ id: string }>(tx, sql`insert into public.incomes (id, user_id, amount, source, note, statement_origin, income_date, income_type) values ${values} on conflict (id) do nothing returning id`)) saved.add(r.id);
    }
  }

  // Tag with the account: new rows and rows an earlier import saved without one (never overrides an existing tag).
  if (accountId) {
    for (const group of chunk(items, 200)) {
      const pairs = sql.join(group.map((i) => sql`(${i.row.direction}, ${i.id}::uuid)`), sql`, `);
      try {
        await tx.transaction((sp) => rows(sp as unknown as Db, sql`select public.assign_account_if_missing(v.d, v.i, ${accountId}::uuid) from (values ${pairs}) as v(d, i)`));
      } catch (error) {
        // Before migration 044 there is no such function: tag the old way, one row at a time.
        if ((toAppError(error) as { pgCode?: string }).pgCode !== "42883") throw error;
        for (const i of group) await rows(tx, sql`select public.save_transaction_analysis(${i.row.direction}, ${i.id}::uuid, null, ${accountId}::uuid, null)`);
      }
    }
  }
  return items.map((i) => ({ key: i.row.key, outcome: saved.has(i.id) ? "saved" as const : "duplicate" as const }));
}

type Existing = { id: string; amount: number | string; date: string; description: string | null; note: string | null; income_type: string | null; source: string; status: string | null; occurred_at: string | null };

const MINUTE = 60_000;
/** Two times conflict only when both are known and differ by more than a minute; a missing time proves nothing either way. */
const timesConflict = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && Math.abs(Date.parse(a) - Date.parse(b)) > MINUTE;

/**
 * Which statement rows are already in the user's records. A row counts as existing when an expense or income with the
 * same direction, calendar date and satang amount is there (and, if both carry a time, the same minute). Each existing
 * record can account for one statement row only, so two real 25 baht rides on a day with one saved ride leave one new.
 * A row this very file saved earlier is matched first. The keys of the result are the rows to leave out of an import.
 */
export async function statementDuplicates(tx: Db, userId: string, fingerprint: string, bank: StatementImport["bank"], statementRows: { key: string; date: string; amount: number; direction: string; occurredAt?: string }[]) {
  const dates = statementRows.map((r) => r.date).sort();
  const result: Record<string, { id: string; date: string; amount: number; description: string; source: string }[]> = {};
  for (const direction of ["expense", "income"] as const) {
    const selection = statementRows.filter((r) => r.direction === direction);
    if (!selection.length) continue;
    const found = direction === "expense"
      ? await rows<{ r: Existing }>(tx, sql`select jsonb_build_object('id', id, 'amount', amount, 'date', expense_date, 'description', merchant_name, 'note', note, 'income_type', null, 'source', source, 'status', status, 'occurred_at', occurred_at) as r from public.expenses where user_id = ${userId} and expense_date between ${dates[0]} and ${dates[dates.length - 1]} order by id`)
      : await rows<{ r: Existing }>(tx, sql`select jsonb_build_object('id', id, 'amount', amount, 'date', income_date, 'description', null, 'note', note, 'income_type', income_type, 'source', source, 'status', null, 'occurred_at', occurred_at) as r from public.incomes where user_id = ${userId} and income_date between ${dates[0]} and ${dates[dates.length - 1]} order by id`);
    const byKey = new Map<string, Existing[]>();
    for (const { r } of found) {
      if (r.status === "cancelled") continue;
      const key = `${r.date}:${Math.round(Number(r.amount) * 100)}`;
      byKey.set(key, [...(byKey.get(key) ?? []), r]);
    }
    const groups = new Map<string, typeof selection>();
    for (const row of selection) {
      const key = `${row.date}:${Math.round(row.amount * 100)}`;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    for (const [groupKey, groupRows] of groups) {
      const free = [...(byKey.get(groupKey) ?? [])];
      const take = (row: (typeof selection)[number], pick: (m: Existing) => boolean) => {
        const at = free.findIndex(pick);
        if (at < 0) return false;
        const [m] = free.splice(at, 1);
        result[row.key] = [{ id: m.id, date: row.date, amount: Number(m.amount), source: m.source, description: m.description || m.note || m.income_type || "Existing entry" }];
        return true;
      };
      const rest: typeof selection = [];
      for (const row of groupRows) {
        const ownId = await statementRowId(userId, fingerprint, row.key, bank);
        if (!take(row, (m) => m.id === ownId)) rest.push(row);
      }
      for (const row of rest) take(row, (m) => !timesConflict(row.occurredAt, m.occurred_at));
    }
  }
  return result;
}
