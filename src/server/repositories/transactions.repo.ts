import { sql, type SQL } from "drizzle-orm";

import { AppError } from "../../domain/errors";
import type { ExpenseChange, ExpenseCreate, IncomeChange, IncomeCreate } from "../../domain/schemas/transactions";
import type { Expense, Income } from "../../types/finance";
import type { Db } from "../db/client";
import { list, rows } from "../db/user-scope";
import { mapAnalysisRow, mapExpenseRow, mapIncomeRow, isStatementRecord, type AnalysisRow, type ExpenseRow, type IncomeRow } from "../mappers/transactions";

// Raw SQL on purpose: the RPC functions and the transaction_analysis view live in the database (supabase/migrations).
// Every statement names the user id, and the scope's RLS role checks it again.

const nextMonth = (monthStart: string) => {
  const [year, month] = monthStart.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
};

export type ExpenseFilter = { scope: "all" | "pending" | string } | { from: string; to: string } | { since: string };

const set = (entries: [string, unknown][]): SQL => sql.join(entries.map(([column, value]) => sql`${sql.raw(column)} = ${value}`), sql`, `);

// ---------- analysis ----------

const ID_LIMIT = 500;

/** Analysis rows for the entries on screen; reads the user's whole table past ID_LIMIT entries (one scan beats many lookups). */
async function analysisRows(tx: Db, userId: string, expenseIds: string[], incomeIds: string[]): Promise<AnalysisRow[]> {
  const wide = expenseIds.length + incomeIds.length > ID_LIMIT;
  const where = wide
    ? sql`user_id = ${userId}`
    : sql`user_id = ${userId} and (${expenseIds.length ? sql`expense_id in ${list(expenseIds)}` : sql`false`} or ${incomeIds.length ? sql`income_id in ${list(incomeIds)}` : sql`false`})`;
  return (await rows<{ r: AnalysisRow }>(tx, sql`select to_jsonb(a) as r from public.transaction_analysis a where ${where}`)).map((x) => x.r);
}

export async function attachAnalysis(tx: Db, userId: string, expenses: Expense[], incomes: Income[]): Promise<{ expenses: Expense[]; incomes: Income[] }> {
  if (!expenses.length && !incomes.length) return { expenses, incomes };
  const found = await analysisRows(tx, userId, expenses.map((e) => e.id), incomes.map((i) => i.id));
  const byExpense = new Map(found.filter((r) => r.expense_id).map((r) => [r.expense_id, r]));
  const byIncome = new Map(found.filter((r) => r.income_id).map((r) => [r.income_id, r]));
  return {
    expenses: expenses.map((e) => (byExpense.has(e.id) ? { ...e, analysis: mapAnalysisRow(byExpense.get(e.id)!) } : e)),
    incomes: incomes.map((i) => (byIncome.has(i.id) ? { ...i, analysis: mapAnalysisRow(byIncome.get(i.id)!) } : i)),
  };
}

// ---------- expenses ----------

export async function listExpenses(tx: Db, userId: string, filter: ExpenseFilter): Promise<Expense[]> {
  const where = "since" in filter
    ? sql`(expense_date >= ${filter.since} or status = 'pending')` // pending rows stay visible whatever their date until reviewed
    : "from" in filter
    ? sql`expense_date >= ${filter.from} and expense_date <= ${filter.to}`
    : filter.scope === "all" ? sql`true`
    : filter.scope === "pending" ? sql`status = 'pending'`
    : sql`expense_date >= ${filter.scope} and expense_date < ${nextMonth(filter.scope)}`;
  const found = await rows<{ r: ExpenseRow }>(tx, sql`select to_jsonb(e) as r from public.expenses e where user_id = ${userId} and ${where} order by expense_date desc, created_at desc, id asc`);
  return (await attachAnalysis(tx, userId, found.map((x) => mapExpenseRow(x.r)), [])).expenses;
}

export async function createExpense(tx: Db, userId: string, input: ExpenseCreate): Promise<Expense> {
  if (input.accountId && input.status !== "cancelled") {
    // Entry and account in one transaction, so a failure never leaves an expense without its account.
    const [row] = await rows<{ r: ExpenseRow }>(tx, sql`select to_jsonb(public.create_expense_with_account(${input.amount}::numeric, ${input.merchantName}, ${input.expenseDate}::date, ${input.category}, ${input.paymentMethod}, ${input.status}, ${input.note}, ${input.occurredAt ?? null}::timestamptz, ${input.accountId}::uuid)) as r`);
    return mapExpenseRow(row.r);
  }
  const columns: [string, unknown][] = [["user_id", userId], ["amount", input.amount], ["merchant_name", input.merchantName], ["expense_date", input.expenseDate], ["category", input.category], ["payment_method", input.paymentMethod], ["source", input.source], ["status", input.status], ["note", input.note], ["ai_confidence", input.aiConfidence ?? null]];
  if (input.occurredAt !== undefined) columns.push(["occurred_at", input.occurredAt]);
  const [row] = await rows<{ r: ExpenseRow }>(tx, sql`with ins as (insert into public.expenses (${sql.raw(columns.map(([c]) => c).join(", "))}) values (${sql.join(columns.map(([, v]) => sql`${v}`), sql`, `)}) returning *) select to_jsonb(ins) as r from ins`);
  return mapExpenseRow(row.r);
}

export async function updateExpense(tx: Db, userId: string, id: string, patch: ExpenseChange): Promise<Expense | null> {
  const columns: [string, unknown][] = [];
  const map: Record<string, string> = { amount: "amount", merchantName: "merchant_name", expenseDate: "expense_date", category: "category", paymentMethod: "payment_method", source: "source", status: "status", note: "note", occurredAt: "occurred_at" };
  for (const [key, column] of Object.entries(map)) if (key in patch) columns.push([column, (patch as Record<string, unknown>)[key]]);
  if (!columns.length) return null;
  const [current] = await rows<{ r: ExpenseRow }>(tx, sql`select to_jsonb(e) as r from public.expenses e where id = ${id} and user_id = ${userId}`);
  if (!current) throw AppError.notFound("Expense not found (or not owned by the current user)");
  if (isStatementRecord(mapExpenseRow(current.r))) throw AppError.badRequest("Statement entries cannot be edited");
  const [row] = await rows<{ r: ExpenseRow }>(tx, sql`with up as (update public.expenses set ${set(columns)} where id = ${id} and user_id = ${userId} returning *) select to_jsonb(up) as r from up`);
  return mapExpenseRow(row.r);
}

export async function deleteExpense(tx: Db, userId: string, id: string): Promise<void> {
  const gone = await rows<{ id: string }>(tx, sql`delete from public.expenses where id = ${id} and user_id = ${userId} returning id`);
  if (!gone.length) throw AppError.notFound("Expense not found (or not owned by the current user)");
}

/** Same date and satang amount: a warning, never proof. */
export async function expenseDuplicates(tx: Db, userId: string, amount: number, date: string, excludeId?: string): Promise<Expense[]> {
  const found = await rows<{ r: ExpenseRow }>(tx, sql`select to_jsonb(e) as r from public.expenses e where user_id = ${userId} and expense_date = ${date} and amount = ${amount} and status <> 'cancelled' order by id`);
  return found.map((x) => mapExpenseRow(x.r)).filter((e) => e.id !== excludeId);
}

// ---------- incomes ----------

/** `until` (inclusive) only narrows `since`: together they are a date range, e.g. one payday cycle. */
export async function listIncomes(tx: Db, userId: string, monthStart?: string, since?: string, until?: string): Promise<Income[]> {
  const where = since && until ? sql`income_date >= ${since} and income_date <= ${until}` : since ? sql`income_date >= ${since}` : monthStart ? sql`income_date >= ${monthStart} and income_date < ${nextMonth(monthStart)}` : sql`true`;
  const found = await rows<{ r: IncomeRow }>(tx, sql`select to_jsonb(i) as r from public.incomes i where user_id = ${userId} and ${where} order by income_date desc, created_at desc, id asc`);
  return (await attachAnalysis(tx, userId, [], found.map((x) => mapIncomeRow(x.r)))).incomes;
}

export async function createIncome(tx: Db, userId: string, input: IncomeCreate): Promise<Income> {
  if (input.accountId) {
    const [row] = await rows<{ r: IncomeRow }>(tx, sql`select to_jsonb(public.create_income_with_account(${input.amount}::numeric, ${input.incomeType}, ${input.incomeDate}::date, ${input.note}, ${input.occurredAt ?? null}::timestamptz, ${input.accountId}::uuid)) as r`);
    return mapIncomeRow(row.r);
  }
  const columns: [string, unknown][] = [["user_id", userId], ["amount", input.amount], ["income_date", input.incomeDate], ["income_type", input.incomeType], ["source", input.source ?? "web"], ["note", input.note]];
  if (input.occurredAt !== undefined) columns.push(["occurred_at", input.occurredAt]);
  const [row] = await rows<{ r: IncomeRow }>(tx, sql`with ins as (insert into public.incomes (${sql.raw(columns.map(([c]) => c).join(", "))}) values (${sql.join(columns.map(([, v]) => sql`${v}`), sql`, `)}) returning *) select to_jsonb(ins) as r from ins`);
  return mapIncomeRow(row.r);
}

export async function updateIncome(tx: Db, userId: string, id: string, patch: IncomeChange): Promise<Income | null> {
  const columns: [string, unknown][] = [];
  const map: Record<string, string> = { amount: "amount", incomeDate: "income_date", incomeType: "income_type", source: "source", note: "note", occurredAt: "occurred_at" };
  for (const [key, column] of Object.entries(map)) if (key in patch) columns.push([column, (patch as Record<string, unknown>)[key]]);
  if (!columns.length) return null;
  const [current] = await rows<{ r: IncomeRow }>(tx, sql`select to_jsonb(i) as r from public.incomes i where id = ${id} and user_id = ${userId}`);
  if (!current) throw AppError.notFound("Income not found (or not owned by the current user)");
  if (isStatementRecord(mapIncomeRow(current.r))) throw AppError.badRequest("Statement entries cannot be edited");
  const [row] = await rows<{ r: IncomeRow }>(tx, sql`with up as (update public.incomes set ${set(columns)} where id = ${id} and user_id = ${userId} returning *) select to_jsonb(up) as r from up`);
  return mapIncomeRow(row.r);
}

export async function deleteIncome(tx: Db, userId: string, id: string): Promise<void> {
  const gone = await rows<{ id: string }>(tx, sql`delete from public.incomes where id = ${id} and user_id = ${userId} returning id`);
  if (!gone.length) throw AppError.notFound("Income not found (or not owned by the current user)");
}
