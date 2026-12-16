import { sql } from "drizzle-orm";

import { AppError } from "../../domain/errors";
import type { BudgetChange, BudgetCreate } from "../../domain/schemas/budgets";
import type { Budget } from "../../types/finance";
import type { Db } from "../db/client";
import { rows } from "../db/user-scope";

type BudgetRow = { id: string; user_id: string; category: string; month_start: string; amount: number | string; created_at: string; updated_at: string };
const map = (r: BudgetRow): Budget => ({ id: r.id, userId: r.user_id, category: r.category, monthStart: r.month_start, amount: Number(r.amount), createdAt: r.created_at, updatedAt: r.updated_at });
const notFound = () => AppError.notFound("Budget not found (or not owned by the current user)");

export async function listBudgets(tx: Db, userId: string, month: string): Promise<Budget[]> {
  return (await rows<{ r: BudgetRow }>(tx, sql`select to_jsonb(b) as r from public.budgets b where user_id = ${userId} and month_start = ${month}::date order by category asc`)).map((x) => map(x.r));
}
export async function createBudget(tx: Db, userId: string, input: BudgetCreate): Promise<Budget> {
  const [row] = await rows<{ r: BudgetRow }>(tx, sql`with ins as (insert into public.budgets (user_id, category, month_start, amount) values (${userId}, ${input.category}, ${input.monthStart}::date, ${input.amount}) returning *) select to_jsonb(ins) as r from ins`);
  return map(row.r);
}
export async function updateBudget(tx: Db, userId: string, id: string, patch: BudgetChange): Promise<Budget | null> {
  const parts = [];
  if (patch.category !== undefined) parts.push(sql`category = ${patch.category}`);
  if (patch.monthStart !== undefined) parts.push(sql`month_start = ${patch.monthStart}::date`);
  if (patch.amount !== undefined) parts.push(sql`amount = ${patch.amount}`);
  if (!parts.length) return null;
  const [row] = await rows<{ r: BudgetRow }>(tx, sql`with up as (update public.budgets set ${sql.join(parts, sql`, `)} where id = ${id}::uuid and user_id = ${userId} returning *) select to_jsonb(up) as r from up`);
  if (!row) throw notFound();
  return map(row.r);
}
export async function deleteBudget(tx: Db, userId: string, id: string): Promise<void> {
  const gone = await rows<{ id: string }>(tx, sql`delete from public.budgets where id = ${id}::uuid and user_id = ${userId} returning id`);
  if (!gone.length) throw notFound();
}
/** Copies missing categories from the previous month; the RPC writes the whole copy atomically. */
export async function copyPreviousMonth(tx: Db, month: string): Promise<number> {
  const [row] = await rows<{ n: number }>(tx, sql`select public.copy_previous_month_budgets(p_month => ${month}::date) as n`);
  return Number(row.n);
}
