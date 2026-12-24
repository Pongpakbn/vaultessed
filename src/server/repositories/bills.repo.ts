import { sql } from "drizzle-orm";

import { AppError } from "../../domain/errors";
import type { BillChange, BillCreate, BillPaymentIn, InstallmentPlanIn } from "../../domain/schemas/bills";
import { settledThroughForReschedule, toBangkokISODate } from "../../lib/finance-calc";
import type { BillPaidPeriod, Expense, RecurringBill } from "../../types/finance";
import type { Db } from "../db/client";
import { attempt, missingFunction } from "../db/attempt";
import { list, rows } from "../db/user-scope";
import { mapBillRow, type BillRow } from "../mappers/bills";
import { mapExpenseRow, type ExpenseRow } from "../mappers/transactions";
import { attachAnalysis } from "./transactions.repo";

const uuid = (v: string | null | undefined) => sql`${v ?? null}::uuid`;
const set = (entries: [string, unknown][]) => sql.join(entries.map(([column, value]) => sql`${sql.raw(column)} = ${value}`), sql`, `);

// ---------- bills ----------

/** Adds each bill's recorded payments, read in one query. */
async function toBills(tx: Db, userId: string, billRows: BillRow[]): Promise<RecurringBill[]> {
  // Before migration 053 a payment has no period, and the bills go out without one.
  if (!billRows.length || billRows[0].settled_through === undefined) return billRows.map((row) => mapBillRow(row, []));
  const payments = await rows<{ bill_id: string; r: BillPaidPeriod }>(tx, sql`
    select p.bill_id, jsonb_build_object('dueDate', p.due_date, 'from', p.covers_from, 'to', p.covers_to, 'amount', e.amount) as r
    from public.bill_payments p join public.expenses e on e.id = p.expense_id
    where p.user_id = ${userId} and p.bill_id in ${list(billRows.map((row) => row.id))} order by p.due_date`);
  const byBill = Map.groupBy(payments, (p) => p.bill_id);
  return billRows.map((row) => mapBillRow(row, (byBill.get(row.id) ?? []).map((p) => p.r)));
}

export async function listBills(tx: Db, userId: string): Promise<RecurringBill[]> {
  const found = await rows<{ r: BillRow }>(tx, sql`select to_jsonb(b) as r from public.recurring_bills b where user_id = ${userId} order by due_day asc, name asc`);
  return toBills(tx, userId, found.map((x) => x.r));
}

/** The settled_through to save with a schedule change, or undefined when it stays as it is. */
async function settledThroughAfter(tx: Db, userId: string, id: string, patch: BillChange): Promise<string | undefined> {
  if (!("frequency" in patch || "dueDay" in patch || "dueMonth" in patch)) return undefined;
  // Locked like in record_bill_payment_for_user, so a payment cannot land between this read and the update.
  const found = await rows<{ r: BillRow }>(tx, sql`select to_jsonb(b) as r from public.recurring_bills b where id = ${id} and user_id = ${userId} for update`);
  const [bill] = await toBills(tx, userId, found.map((x) => x.r));
  if (!bill) return undefined;
  const changed = (["frequency", "dueDay", "dueMonth"] as const).some((key) => key in patch && (patch[key] ?? null) !== bill[key]);
  const settled = changed ? settledThroughForReschedule(bill, toBangkokISODate(new Date())) : null;
  return settled && settled !== bill.settledThrough ? settled : undefined;
}

export async function createBill(tx: Db, userId: string, input: BillCreate): Promise<RecurringBill> {
  const columns: [string, unknown][] = [["user_id", userId], ["name", input.name], ["amount", input.amount], ["frequency", input.frequency], ["due_day", input.dueDay], ["due_month", input.frequency === "yearly" ? input.dueMonth : null], ["category", input.category], ["is_active", input.isActive]];
  // Only sent when set, so a database from before migration 047 still saves ordinary bills.
  if (input.accountId) columns.push(["account_id", input.accountId]);
  if (input.cardAccountId) columns.push(["card_account_id", input.cardAccountId]);
  const [row] = await rows<{ r: BillRow }>(tx, sql`with ins as (insert into public.recurring_bills (${sql.raw(columns.map(([c]) => c).join(", "))}) values (${sql.join(columns.map(([, v]) => sql`${v}`), sql`, `)}) returning *) select to_jsonb(ins) as r from ins`);
  return mapBillRow(row.r, []);
}

export async function updateBill(tx: Db, userId: string, id: string, patch: BillChange): Promise<RecurringBill | null> {
  const map: Record<string, string> = { name: "name", amount: "amount", frequency: "frequency", dueDay: "due_day", dueMonth: "due_month", category: "category", isActive: "is_active", accountId: "account_id", cardAccountId: "card_account_id" };
  const columns: [string, unknown][] = [];
  for (const [key, column] of Object.entries(map)) if (key in patch) columns.push([column, (patch as Record<string, unknown>)[key] ?? null]);
  if (!columns.length) return null;
  const settledThrough = await settledThroughAfter(tx, userId, id, patch);
  if (settledThrough) columns.push(["settled_through", settledThrough]);
  const [row] = await rows<{ r: BillRow }>(tx, sql`with up as (update public.recurring_bills set ${set(columns)} where id = ${id} and user_id = ${userId} returning *) select to_jsonb(up) as r from up`);
  if (!row) throw AppError.notFound("Recurring bill not found (or not owned by the current user)");
  const [bill] = await toBills(tx, userId, [row.r]);
  return bill;
}

export async function deleteBill(tx: Db, userId: string, id: string): Promise<void> {
  const gone = await rows<{ id: string }>(tx, sql`delete from public.recurring_bills where id = ${id} and user_id = ${userId} returning id`);
  if (!gone.length) throw AppError.notFound("Recurring bill not found (or not owned by the current user)");
}

// ---------- payments ----------

export async function recordBillPayment(tx: Db, billId: string, input: BillPaymentIn): Promise<Expense> {
  const isNew = input.kind === "new";
  const accountId = isNew ? input.accountId ?? null : null;
  const args = sql`p_bill_id => ${uuid(billId)}, p_due_date => ${input.dueDate}::date, p_amount => ${isNew ? input.amount : null}::numeric, p_paid_on => ${isNew ? input.paidOn : null}::date, p_expense_id => ${uuid(input.kind === "existing" ? input.expenseId : null)}`;
  // With an account the expense is created and tagged in one transaction (migration 043).
  const [row] = await rows<{ r: ExpenseRow }>(tx, accountId
    ? sql`select to_jsonb(public.record_bill_payment_with_account(${args}, p_account_id => ${uuid(accountId)})) as r`
    : sql`select to_jsonb(public.record_bill_payment(${args})) as r`);
  return mapExpenseRow(row.r);
}

/**
 * Confirmed expenses that could be the payment of this bill occurrence, newest first.
 * - An ordinary bill: transfer legs are left out (a transfer cannot pay it); expenses from the bill's account come first.
 * - A credit-card bill: only transfer legs into that card (paying a card is a transfer, not spending).
 */
export async function billPaymentCandidates(tx: Db, userId: string, billId: string, dueDate: string, bill: { accountId?: string; cardAccountId?: string }): Promise<Expense[]> {
  const found = await rows<{ r: ExpenseRow }>(tx, sql`
    select to_jsonb(e) as r from public.expenses e
    where e.user_id = ${userId} and e.status = 'confirmed' and (e.recurring_bill_id is null or e.recurring_bill_id = ${billId}::uuid)
      and e.expense_date >= (${dueDate}::date - 31) and e.expense_date <= least(${dueDate}::date + 31, (now() at time zone 'Asia/Bangkok')::date)
      and not exists (select 1 from public.bill_payments p where p.expense_id = e.id)
    order by e.expense_date desc limit 200`);
  if (!found.length) return [];
  const open = (await attachAnalysis(tx, userId, found.map((x) => mapExpenseRow(x.r)), [])).expenses;
  if (bill.cardAccountId) {
    const legs = await rows<{ expense_id: string }>(tx, sql`select expense_id from public.account_transfers where user_id = ${userId} and to_account_id = ${bill.cardAccountId}::uuid and expense_id in ${list(open.map((e) => e.id))}`);
    const intoCard = new Set(legs.map((r) => r.expense_id));
    return open.filter((e) => intoCard.has(e.id));
  }
  const fromBillAccount = (e: Expense) => Number(!!bill.accountId && e.analysis?.accountId === bill.accountId);
  return open.filter((e) => e.analysis?.kind !== "transfer").map((e, index) => ({ e, index })).sort((a, b) => fromBillAccount(b.e) - fromBillAccount(a.e) || a.index - b.index).map(({ e }) => e);
}

/** The bill's recorded payments, newest first (at most `limit`). */
export async function billPayments(tx: Db, userId: string, billId: string, limit: number) {
  const links = await rows<{ expense_id: string; due_date: string }>(tx, sql`select expense_id, due_date from public.bill_payments where user_id = ${userId} and bill_id = ${billId}::uuid order by due_date desc limit ${limit}`);
  if (!links.length) return [];
  const found = await rows<{ r: Pick<ExpenseRow, "id" | "expense_date" | "note" | "amount" | "source" | "status"> }>(tx, sql`select jsonb_build_object('id', id, 'expense_date', expense_date, 'note', note, 'amount', amount, 'source', source, 'status', status) as r from public.expenses where user_id = ${userId} and id in ${list(links.map((l) => l.expense_id))} order by expense_date desc`);
  return found.map(({ r }) => ({ expenseId: r.id, paidOn: r.expense_date, dueDate: links.find((l) => l.expense_id === r.id)?.due_date ?? null, amount: Number(r.amount), source: r.source, status: r.status }));
}

// ---------- installments ----------

export async function installmentState(tx: Db, userId: string) {
  const plans = await rows<{ r: { id: string; name: string; is_active: boolean; terms: { dueDate: string; amount: number }[]; account_id?: string | null } }>(tx, sql`select to_jsonb(p) as r from public.installment_plans p where user_id = ${userId} order by id`);
  const payments = await rows<{ r: { id: string; plan_id: string; due_date: string; expense_id: string } }>(tx, sql`select to_jsonb(p) as r from public.installment_payments p where user_id = ${userId} order by id`);
  return {
    plans: plans.map(({ r }) => ({ id: r.id, name: r.name, isActive: r.is_active, terms: r.terms, accountId: r.account_id ?? null })),
    payments: payments.map(({ r }) => ({ id: r.id, planId: r.plan_id, dueDate: r.due_date, expenseId: r.expense_id })),
  };
}

export async function saveInstallmentPlan(tx: Db, input: InstallmentPlanIn): Promise<void> {
  const terms = JSON.stringify(input.terms);
  const call = (s: Db, withAccount: boolean) => rows(s, withAccount
    ? sql`select public.save_installment_plan(p_id => ${uuid(input.id)}, p_name => ${input.name}, p_terms => ${terms}::jsonb, p_active => ${input.isActive}, p_account_id => ${uuid(input.accountId)})`
    : sql`select public.save_installment_plan(p_id => ${uuid(input.id)}, p_name => ${input.name}, p_terms => ${terms}::jsonb, p_active => ${input.isActive})`);
  let result = await attempt(tx, (s) => call(s, true));
  // Before migration 047 only the four-argument version exists: fine for a plan without an account.
  if (!result.ok && missingFunction(result.error)) {
    if (input.accountId) throw new AppError("MIGRATION_MISSING", 503, "needs_047", "42883");
    result = await attempt(tx, (s) => call(s, false));
  }
  if (!result.ok) throw result.error;
}
export const linkInstallmentPayment = (tx: Db, planId: string, dueDate: string, expenseId: string) =>
  rows(tx, sql`select public.link_installment_payment(p_plan_id => ${uuid(planId)}, p_due_date => ${dueDate}::date, p_expense_id => ${uuid(expenseId)})`).then(() => undefined);
export const reconcileInstallmentPayment = (tx: Db, planId: string, dueDate: string, expenseId: string, expected: number, actual: number) =>
  rows(tx, sql`select public.reconcile_installment_payment(p_plan_id => ${uuid(planId)}, p_due_date => ${dueDate}::date, p_expense_id => ${uuid(expenseId)}, p_expected_amount => ${expected}::numeric, p_actual_amount => ${actual}::numeric)`).then(() => undefined);
export const unlinkInstallmentPayment = (tx: Db, paymentId: string) =>
  rows(tx, sql`select public.unlink_installment_payment(p_payment_id => ${uuid(paymentId)})`).then(() => undefined);
