import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountDetails, AccountKind, AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";
import { api, ApiError, toApiError } from "@/lib/api-client";
import { readAllRows } from "./read-all";

type Annotation = { id: string; expense_id: string | null; income_id: string | null; analysis_category: string | null; kind: TransactionAnalysis["kind"]; account_id: string | null; account_name: string | null; transfer_id: string | null; refund_expense_id: string | null; refund_category: string | null; balance_treatment: TransactionAnalysis["balanceTreatment"]; balance_anchor: string | null };

const mapAnnotation = (r: Annotation): TransactionAnalysis => ({ category: r.analysis_category, kind: r.kind, accountId: r.account_id, accountName: r.account_name, transferId: r.transfer_id, refundExpenseId: r.refund_expense_id, refundCategory: r.refund_category, balanceTreatment: r.balance_treatment, balanceAnchor: r.balance_anchor });

/** Analysis for just these expenses (a small read, unlike attachTransactionAnalysis which reads every row). */
export async function attachExpenseAnalysis(supabase: SupabaseClient, expenses: Expense[]): Promise<Expense[]> {
  if (!expenses.length) return expenses;
  const { data, error } = await supabase.from("transaction_analysis").select("*").in("expense_id", expenses.map(e => e.id));
  // Before migration 033 there is no analysis to attach; the rows are still usable without it.
  if (error) return expenses;
  const byExpense = new Map((data as Annotation[]).map(r => [r.expense_id, r]));
  return expenses.map(e => byExpense.has(e.id) ? { ...e, analysis: mapAnnotation(byExpense.get(e.id)!) } : e);
}

/**
 * Analysis rows for the entries on screen. A month holds a few hundred entries but the table holds every entry the user
 * ever analysed, so reading it whole on each page load was the bulk of the load time.
 *
 * Simple version: read the whole table (still used past ENTRY_LIMIT, where many small requests cost more than one scan).
 * Not yet timed against production data; the saving is the table scan, which grows with history while a month does not.
 * Watch out: ids go in the URL, so keep ID_CHUNK small (100 uuids is ~4 KB; thousands overflow the request line).
 */
const ID_CHUNK = 100;
const ENTRY_LIMIT = 500;
const chunk = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
async function readAnalysisRows(supabase: SupabaseClient, userId: string | null, expenseIds: string[], incomeIds: string[]): Promise<Annotation[]> {
  if (expenseIds.length + incomeIds.length > ENTRY_LIMIT) {
    return readAllRows<Annotation>((from, to) => {
      let query = supabase.from("transaction_analysis").select("*");
      if (userId) query = query.eq("user_id", userId);
      return query.order("id", { ascending: true }).range(from, to);
    });
  }
  const requests = [
    ...chunk(expenseIds, ID_CHUNK).map(ids => ["expense_id", ids] as const),
    ...chunk(incomeIds, ID_CHUNK).map(ids => ["income_id", ids] as const),
  ];
  const results = await Promise.all(requests.map(async ([column, ids]) => {
    let query = supabase.from("transaction_analysis").select("*").in(column, ids);
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Annotation[];
  }));
  return results.flat();
}

export async function attachTransactionAnalysis(supabase: SupabaseClient, userId: string | null, expenses: Expense[], incomes: Income[]): Promise<{ expenses: Expense[]; incomes: Income[] }> {
  if (!expenses.length && !incomes.length) return { expenses, incomes };
  const rows = await readAnalysisRows(supabase, userId, expenses.map(e => e.id), incomes.map(i => i.id)).catch(error => {
    const code = (error as { code?: string } | null)?.code;
    throw new Error(code === "PGRST205" || code === "42P01"
      ? "ฐานข้อมูลของเว็บนี้ยังไม่ได้อัปเดตข้อมูลวิเคราะห์ กรุณาติดต่อผู้ดูแลระบบ"
      : "โหลดข้อมูลวิเคราะห์รายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  });
  const byExpense = new Map(rows.filter(r => r.expense_id).map(r => [r.expense_id, r]));
  const byIncome = new Map(rows.filter(r => r.income_id).map(r => [r.income_id, r]));
  const map = mapAnnotation;
  return {
    expenses: expenses.map(e => byExpense.has(e.id) ? { ...e, analysis: map(byExpense.get(e.id)!) } : e),
    incomes: incomes.map(i => byIncome.has(i.id) ? { ...i, analysis: map(byIncome.get(i.id)!) } : i),
  };
}

export type AccountRow = { id: string; name: string; opening_balance?: number | string | null; opening_balance_date?: string | null; kind?: AccountKind; institution?: string | null; number_last4?: string | null; archived_at?: string | null; is_default?: boolean; statement_day?: number | null; due_day?: number | null };

/** Postgres "undefined column" / PostgREST "column not found": the database predates a migration. */
export const isMissingColumn = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === "42703" || e?.code === "PGRST204" || /column .* does not exist/i.test(e?.message ?? "");
};

export function mapAccountRow(r: AccountRow): FinancialAccount {
  return {
    id: r.id, name: r.name,
    openingBalance: r.opening_balance == null ? null : Number(r.opening_balance), openingBalanceDate: r.opening_balance_date ?? null,
    ...(r.kind ? { kind: r.kind, institution: r.institution ?? null, numberLast4: r.number_last4 ?? null, archivedAt: r.archived_at ?? null } : {}),
    ...(r.is_default !== undefined ? { isDefault: r.is_default } : {}),
    ...(r.statement_day !== undefined ? { statementDay: r.statement_day, dueDay: r.due_day ?? null } : {}),
  };
}

/** Trimmed, validated account details. Throws a Thai message on bad input. */
export function cleanAccountDetails(input: AccountDetails): AccountDetails {
  const name = input.name.trim(), institution = input.institution?.trim() || null, numberLast4 = input.numberLast4?.trim() || null;
  if (!name || name.length > 60) throw new Error("ชื่อบัญชีต้องยาว 1–60 ตัวอักษร");
  if (institution && institution.length > 40) throw new Error("ชื่อธนาคารหรือผู้ให้บริการต้องไม่เกิน 40 ตัวอักษร");
  if (numberLast4 && !/^\d{4}$/.test(numberLast4)) throw new Error("เลขบัญชีใส่เฉพาะ 4 ตัวท้าย เป็นตัวเลข 4 หลัก");
  const day = (value: number | null | undefined, label: string) => {
    if (value == null) return null;
    if (!Number.isInteger(value) || value < 1 || value > 31) throw new Error(`${label}ต้องเป็นวันที่ 1–31`);
    return value;
  };
  // Cycle days belong to credit cards only; any other kind clears them.
  const isCard = input.kind === "credit_card";
  return { name, kind: input.kind, institution, numberLast4, statementDay: isCard ? day(input.statementDay, "วันตัดรอบ") : null, dueDay: isCard ? day(input.dueDay, "วันครบกำหนดชำระ") : null };
}
export type TransferRow = { id: string; from_account_id: string; to_account_id: string; amount: number | string; transfer_date: string; expense_id: string | null; income_id: string | null };
export function mapTransferRow(r: TransferRow): AccountTransfer {
  return { id: r.id, fromAccountId: r.from_account_id, toAccountId: r.to_account_id, amount: Number(r.amount), date: r.transfer_date, expenseId: r.expense_id, incomeId: r.income_id };
}

// ---------- API calls ----------
// Every function below calls the Hono API (src/server). The API runs the query or RPC as the signed-in user in one
// transaction and sends back the database's own error (`pgCode` plus the exception token), which the messages below read.

type Failure = { code?: string; message: string; status: number };
const missingFunction = (e: Failure) => e.code === "PGRST202" || e.code === "42883";

async function run<T>(fn: () => Promise<T>, translate: (failure: Failure) => Error): Promise<T> {
  try { return await fn(); } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) throw new Error("กรุณาเข้าสู่ระบบและเชื่อมต่อฐานข้อมูลก่อน");
      throw translate({ code: error.pgCode, message: error.message, status: error.status });
    }
    throw new Error("เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่");
  }
}
/** Throws the ApiError for a failed response, otherwise returns the response typed as successful. */
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

function analysisMessage(error: Failure): Error {
  const m = error.message;
  return new Error(m.includes("refund_exceeds_expense") ? "ยอดคืนรวมต้องไม่เกินรายจ่ายเดิม"
    : /invalid_refund/.test(m) ? "ระบุยอดเงินคืนมากกว่า 0 และวันที่รับคืนตั้งแต่วันซื้อจนถึงวันนี้"
    : /transaction_already_linked|invalid_transfer_leg/.test(m) ? "รายการถูกเชื่อมแล้ว หรือยอด/วันที่ไม่ตรงกับรายการโอน"
    : /invalid_accounts|account_not_found/.test(m) ? "เลือกบัญชีต้นทางและปลายทางของคุณให้ต่างกัน"
    : m.includes("balance_not_configured") ? "ตั้งยอดเงินจริงก่อนระบุจุดตัดยอด"
    : /batch_linked_or_cancelled/.test(m) ? "บางรายการถูกเชื่อมหรือยกเลิกแล้ว กรุณาโหลดใหม่และเลือกอีกครั้ง"
    : /missing_rule_identity/.test(m) ? "บางรายการไม่มีชื่อร้านหรือรายละเอียด กรุณาปิดการจำกฎแล้วลองใหม่"
    : /invalid_batch/.test(m) ? "เลือก 1–500 รายการและหมวดที่ต้องการ"
    : "บันทึกไม่สำเร็จ กรุณาลองใหม่หรือติดต่อผู้ดูแลระบบ");
}

export async function getFinancialAccounts(): Promise<FinancialAccount[]> {
  // Columns from migrations an older database lacks are simply absent from the rows; the list still loads.
  return run(async () => (await (await ok(await api.accounts.$get())).json()) as FinancialAccount[], e => new Error(e.message));
}

const needs: Record<string, string> = {
  needs_047: "ยังเก็บวันตัดรอบและวันครบกำหนดของบัตรไม่ได้ ต้องติดตั้ง migration 047 ก่อน",
  needs_041: "ยังเก็บประเภท ธนาคาร และเลขบัญชีไม่ได้ ต้องติดตั้ง migration 041 ก่อน",
};
const details = (d: AccountDetails) => ({ name: d.name, kind: d.kind, institution: d.institution, numberLast4: d.numberLast4, statementDay: d.statementDay ?? null, dueDay: d.dueDay ?? null });

/** Set (or clear, with null) an account's balance as of the end of `date`. Needs migration 037. */
export async function setAccountOpeningBalance(id: string, balance: number | null, date: string | null): Promise<void> {
  if (balance !== null && (!Number.isFinite(balance) || Math.abs(balance) > 10_000_000 || Math.round(balance * 100) !== balance * 100)) throw new Error("ยอดเงินต้องอยู่ระหว่าง −10,000,000 ถึง 10,000,000 บาท และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
  if (balance !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error("กรุณาเลือกวันที่ของยอดเงิน");
  await run(async () => { await ok(await api.accounts[":id"]["opening-balance"].$put({ param: { id }, json: { balance, date: balance === null ? null : date } })); },
    e => new Error(e.code === "42703" ? "ยังตั้งยอดเงินต่อบัญชีไม่ได้ ต้องติดตั้ง migration 037 ก่อน" : "บันทึกยอดเงินของบัญชีไม่สำเร็จ กรุณาลองใหม่"));
}
export async function createFinancialAccount(input: AccountDetails): Promise<void> {
  const d = cleanAccountDetails(input);
  await run(async () => { await ok(await api.accounts.$post({ json: details(d) })); },
    e => new Error(needs[e.message] ?? (e.code === "23505" ? "มีบัญชีชื่อนี้แล้ว" : "เพิ่มบัญชีไม่สำเร็จ กรุณาลองใหม่")));
}
export async function updateFinancialAccount(id: string, input: AccountDetails): Promise<void> {
  const d = cleanAccountDetails(input);
  await run(async () => { await ok(await api.accounts[":id"].$patch({ param: { id }, json: details(d) })); },
    e => new Error(e.message.includes("account_is_bill_card") ? "บัตรใบนี้ถูกบิลค่าบัตรผูกอยู่ เปลี่ยนประเภทไม่ได้ ให้ยกเลิกการผูกที่บิลก่อน"
      : needs[e.message] ?? (e.code === "42703" ? "ยังแก้ไขบัญชีไม่ได้ ต้องติดตั้ง migration 041 ก่อน" : e.code === "23505" ? "มีบัญชีชื่อนี้แล้ว" : "บันทึกบัญชีไม่สำเร็จ กรุณาลองใหม่")));
}
/** Deletes an unused account, or hides one that has history. Needs migration 041. */
export async function removeFinancialAccount(id: string): Promise<"deleted" | "archived"> {
  return run(async () => (await (await ok(await api.accounts[":id"].$delete({ param: { id } }))).json()).result,
    e => new Error(missingFunction(e) ? "ยังลบบัญชีไม่ได้ ต้องติดตั้ง migration 041 ก่อน" : "ลบบัญชีไม่สำเร็จ กรุณาลองใหม่"));
}
/** Marks one account as the default for new entries. Needs migration 042. */
export async function setDefaultAccount(id: string): Promise<void> {
  await run(async () => { await ok(await api.accounts[":id"].default.$post({ param: { id } })); },
    e => new Error(missingFunction(e) ? "ยังตั้งบัญชีหลักไม่ได้ ต้องติดตั้ง migration 042 ก่อน" : /account_not_found/.test(e.message) ? "ไม่พบบัญชีนี้ หรือบัญชีถูกซ่อนอยู่" : "ตั้งบัญชีหลักไม่สำเร็จ กรุณาลองใหม่"));
}
export async function restoreFinancialAccount(id: string): Promise<void> {
  await run(async () => { await ok(await api.accounts[":id"].restore.$post({ param: { id } })); }, () => new Error("แสดงบัญชีกลับไม่สำเร็จ กรุณาลองใหม่"));
}
export async function getAccountTransfers(): Promise<AccountTransfer[]> {
  return run(async () => (await (await ok(await api.transfers.$get())).json()) as AccountTransfer[], e => new Error(e.message));
}
export async function saveTransactionAnalysis(direction: "expense" | "income", id: string, category: string | null, accountId: string | null, balanceTreatment: TransactionAnalysis["balanceTreatment"] | null = null) {
  await run(async () => { await ok(await api.transactions[":direction"][":id"].analysis.$put({ param: { direction, id }, json: { category, accountId, balanceTreatment } })); }, analysisMessage);
}
/** Sets (or clears, with null) the account of many entries in one transaction. Needs migration 044. */
export async function bulkSetAccount(direction: "expense" | "income", ids: string[], accountId: string | null): Promise<number> {
  return run(async () => (await (await ok(await api.transactions[":direction"]["bulk-account"].$post({ param: { direction }, json: { ids, accountId } }))).json()).count,
    e => new Error(missingFunction(e) ? "ยังระบุบัญชีหลายรายการไม่ได้ ต้องติดตั้ง migration 044 ก่อน"
      : /batch_linked_or_cancelled/.test(e.message) ? "บางรายการถูกเชื่อมเป็นเงินโอนหรือถูกยกเลิกแล้ว กรุณาโหลดใหม่และเลือกอีกครั้ง"
      : /account_not_found/.test(e.message) ? "ไม่พบบัญชีนี้ หรือบัญชีถูกซ่อนอยู่ กรุณาเลือกบัญชีใหม่"
      : /invalid_batch/.test(e.message) || e.status === 400 ? "เลือก 1–500 รายการ"
      : "ระบุบัญชีไม่สำเร็จ กรุณาลองใหม่"));
}
/** What the transfer suggestions need besides the entries: expenses that pay a bill or installment, and rejected suggestions. */
export async function getTransferMatchData(): Promise<{ paidExpenseIds: Set<string>; dismissals: { expenseId: string | null; incomeId: string | null }[]; dismissalsAvailable: boolean }> {
  const data = await run(async () => (await ok(await api.transfers["match-data"].$get())).json(), e => new Error(e.message));
  return { paidExpenseIds: new Set(data.paidExpenseIds), dismissals: data.dismissals, dismissalsAvailable: data.dismissalsAvailable };
}
function transferMessage(e: Failure): Error {
  return new Error(missingFunction(e) ? "ยังทำส่วนนี้ไม่ได้ ต้องติดตั้ง migration 046 ก่อน"
    : /transaction_already_linked|invalid_transfer_leg/.test(e.message) ? "บางรายการถูกเชื่อมแล้ว หรือยอด/วันที่ไม่ตรงกัน กรุณาโหลดใหม่แล้วตรวจอีกครั้ง ยังไม่มีคู่ใดถูกบันทึก"
    : /invalid_accounts|account_not_found/.test(e.message) ? "เลือกบัญชีต้นทางและปลายทางของคุณให้ต่างกัน"
    : /invalid_batch/.test(e.message) || (e.status === 400 && !e.code) ? "เลือกได้ครั้งละ 1–200 คู่"
    : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
}
export type TransferPairInput = { from: string; to: string; amount: number; date: string; expenseId: string | null; incomeId: string | null };
/** Links every pair or none. Needs migration 046. */
export async function linkTransferPairs(pairs: TransferPairInput[]): Promise<number> {
  return run(async () => (await (await ok(await api.transfers.pairs.$post({ json: { pairs } }))).json()).count, transferMessage);
}
export async function dismissTransferMatch(expenseId: string | null, incomeId: string | null): Promise<void> {
  await run(async () => { await ok(await api.transfers.dismissals.$post({ json: { expenseId, incomeId } })); }, transferMessage);
}
export async function clearTransferDismissals(): Promise<number> {
  return run(async () => (await (await ok(await api.transfers.dismissals.$delete())).json()).count, transferMessage);
}
export async function recordRefund(expenseId: string, input: { incomeId: string } | { amount: number; date: string }) {
  await run(async () => { await ok(await api.refunds.$post({ json: { expenseId, ...input } })); }, analysisMessage);
}
export async function clearRefundLink(incomeId: string) {
  await run(async () => { await ok(await api.refunds[":id"].$delete({ param: { id: incomeId } })); }, analysisMessage);
}
export async function recordAccountTransfer(from: string, to: string, amount: number, date: string, expenseId: string | null = null, incomeId: string | null = null) {
  await run(async () => { await ok(await api.transfers.$post({ json: { from, to, amount, date, expenseId, incomeId } })); }, analysisMessage);
}
export async function linkTransferLeg(transferId: string, direction: "expense" | "income", recordId: string) {
  await run(async () => { await ok(await api.transfers[":id"].legs.$post({ param: { id: transferId }, json: { direction, recordId } })); }, analysisMessage);
}
export async function removeAccountTransfer(id: string) {
  await run(async () => { await ok(await api.transfers[":id"].$delete({ param: { id } })); }, analysisMessage);
}

export type CategoryRule = { id: string; direction: "expense" | "income"; match_text: string; category: string };
export async function getCategoryRules(): Promise<CategoryRule[]> {
  return run(async () => (await (await ok(await api["category-rules"].$get())).json()) as CategoryRule[], e => new Error(e.message));
}
export async function bulkCategorize(direction: "expense" | "income", ids: string[], category: string, remember: boolean): Promise<number> {
  return run(async () => (await (await ok(await api.transactions[":direction"]["bulk-category"].$post({ param: { direction }, json: { ids, category, remember } }))).json()).count, analysisMessage);
}
export async function removeCategoryRule(id: string): Promise<void> {
  await run(async () => { await ok(await api["category-rules"][":id"].$delete({ param: { id } })); }, analysisMessage);
}
