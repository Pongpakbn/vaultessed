import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountDetails, AccountKind, AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";
import { resolveAuthContext } from "./auth-context";
import { readAllRows } from "./read-all";

type Annotation = { id: string; expense_id: string | null; income_id: string | null; analysis_category: string | null; kind: TransactionAnalysis["kind"]; account_id: string | null; account_name: string | null; transfer_id: string | null; refund_expense_id: string | null; refund_category: string | null; balance_treatment: TransactionAnalysis["balanceTreatment"]; balance_anchor: string | null };

export async function attachTransactionAnalysis(supabase: SupabaseClient, userId: string | null, expenses: Expense[], incomes: Income[]): Promise<{ expenses: Expense[]; incomes: Income[] }> {
  if (!expenses.length && !incomes.length) return { expenses, incomes };
  const rows = await readAllRows<Annotation>((from, to) => {
    let query = supabase.from("transaction_analysis").select("*");
    if (userId) query = query.eq("user_id", userId);
    return query.order("id", { ascending: true }).range(from, to);
  }).catch(error => {
    const code = (error as { code?: string } | null)?.code;
    throw new Error(code === "PGRST205" || code === "42P01"
      ? "ฐานข้อมูลของเว็บนี้ยังไม่ได้อัปเดตข้อมูลวิเคราะห์ กรุณาติดต่อผู้ดูแลระบบ"
      : "โหลดข้อมูลวิเคราะห์รายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  });
  const byExpense = new Map(rows.filter(r => r.expense_id).map(r => [r.expense_id, r]));
  const byIncome = new Map(rows.filter(r => r.income_id).map(r => [r.income_id, r]));
  const map = (r: Annotation): TransactionAnalysis => ({ category: r.analysis_category, kind: r.kind, accountId: r.account_id, accountName: r.account_name, transferId: r.transfer_id, refundExpenseId: r.refund_expense_id, refundCategory: r.refund_category, balanceTreatment: r.balance_treatment, balanceAnchor: r.balance_anchor });
  return {
    expenses: expenses.map(e => byExpense.has(e.id) ? { ...e, analysis: map(byExpense.get(e.id)!) } : e),
    incomes: incomes.map(i => byIncome.has(i.id) ? { ...i, analysis: map(byIncome.get(i.id)!) } : i),
  };
}

async function context() {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) throw new Error("กรุณาเข้าสู่ระบบและเชื่อมต่อฐานข้อมูลก่อน");
  return ctx;
}
async function rpc(name: string, args: Record<string, unknown>) {
  const { supabase } = await context();
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const reason = error.message.includes("refund_exceeds_expense") ? "ยอดคืนรวมต้องไม่เกินรายจ่ายเดิม"
      : /invalid_refund/.test(error.message) ? "ระบุยอดเงินคืนมากกว่า 0 และวันที่รับคืนตั้งแต่วันซื้อจนถึงวันนี้"
      : /transaction_already_linked|invalid_transfer_leg/.test(error.message) ? "รายการถูกเชื่อมแล้ว หรือยอด/วันที่ไม่ตรงกับรายการโอน"
      : /invalid_accounts|account_not_found/.test(error.message) ? "เลือกบัญชีต้นทางและปลายทางของคุณให้ต่างกัน"
      : error.message.includes("balance_not_configured") ? "ตั้งยอดเงินจริงก่อนระบุจุดตัดยอด"
      : /batch_linked_or_cancelled/.test(error.message) ? "บางรายการถูกเชื่อมหรือยกเลิกแล้ว กรุณาโหลดใหม่และเลือกอีกครั้ง"
      : /missing_rule_identity/.test(error.message) ? "บางรายการไม่มีชื่อร้านหรือรายละเอียด กรุณาปิดการจำกฎแล้วลองใหม่"
      : /invalid_batch/.test(error.message) ? "เลือก 1–500 รายการและหมวดที่ต้องการ"
      : "บันทึกไม่สำเร็จ กรุณาลองใหม่หรือติดต่อผู้ดูแลระบบ";
    throw new Error(reason);
  }
  return data;
}
type AccountRow = { id: string; name: string; opening_balance?: number | string | null; opening_balance_date?: string | null; kind?: AccountKind; institution?: string | null; number_last4?: string | null; archived_at?: string | null };

/** Postgres "undefined column" / PostgREST "column not found": the database predates a migration. */
export const isMissingColumn = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === "42703" || e?.code === "PGRST204" || /column .* does not exist/i.test(e?.message ?? "");
};

export async function getFinancialAccounts(): Promise<FinancialAccount[]> {
  const { supabase } = await context();
  const read = (columns: string) => readAllRows<AccountRow>((from, to) => supabase.from("financial_accounts").select(columns).order("id", { ascending: true }).range(from, to));
  // Opening balances arrive with 037 and details with 041. Before they run, keep listing accounts without them.
  const fallback = (next: () => Promise<AccountRow[]>) => (error: unknown) => { if (isMissingColumn(error)) return next(); throw error; };
  const rows = await read("id,name,opening_balance,opening_balance_date,kind,institution,number_last4,archived_at")
    .catch(fallback(() => read("id,name,opening_balance,opening_balance_date").catch(fallback(() => read("id,name")))));
  return rows.map(r => ({
    id: r.id, name: r.name,
    openingBalance: r.opening_balance == null ? null : Number(r.opening_balance), openingBalanceDate: r.opening_balance_date ?? null,
    ...(r.kind ? { kind: r.kind, institution: r.institution ?? null, numberLast4: r.number_last4 ?? null, archivedAt: r.archived_at ?? null } : {}),
  }));
}

/** Trimmed, validated account details. Throws a Thai message on bad input. */
export function cleanAccountDetails(input: AccountDetails): AccountDetails {
  const name = input.name.trim(), institution = input.institution?.trim() || null, numberLast4 = input.numberLast4?.trim() || null;
  if (!name || name.length > 60) throw new Error("ชื่อบัญชีต้องยาว 1–60 ตัวอักษร");
  if (institution && institution.length > 40) throw new Error("ชื่อธนาคารหรือผู้ให้บริการต้องไม่เกิน 40 ตัวอักษร");
  if (numberLast4 && !/^\d{4}$/.test(numberLast4)) throw new Error("เลขบัญชีใส่เฉพาะ 4 ตัวท้าย เป็นตัวเลข 4 หลัก");
  return { name, kind: input.kind, institution, numberLast4 };
}
const detailColumns = (d: AccountDetails) => ({ kind: d.kind, institution: d.institution, number_last4: d.numberLast4 });

/** Set (or clear, with null) an account's balance as of the end of `date`. Needs migration 037. */
export async function setAccountOpeningBalance(id: string, balance: number | null, date: string | null): Promise<void> {
  if (balance !== null && (!Number.isFinite(balance) || Math.abs(balance) > 10_000_000 || Math.round(balance * 100) !== balance * 100)) throw new Error("ยอดเงินต้องอยู่ระหว่าง −10,000,000 ถึง 10,000,000 บาท และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
  if (balance !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error("กรุณาเลือกวันที่ของยอดเงิน");
  const { supabase } = await context();
  const { error } = await supabase.from("financial_accounts").update({ opening_balance: balance, opening_balance_date: balance === null ? null : date }).eq("id", id);
  if (error) throw new Error(isMissingColumn(error) ? "ยังตั้งยอดเงินต่อบัญชีไม่ได้ ต้องติดตั้ง migration 037 ก่อน" : "บันทึกยอดเงินของบัญชีไม่สำเร็จ กรุณาลองใหม่");
}
export async function createFinancialAccount(input: AccountDetails): Promise<void> {
  const details = cleanAccountDetails(input);
  const { supabase, user } = await context();
  let { error } = await supabase.from("financial_accounts").insert({ user_id: user.id, name: details.name, ...detailColumns(details) });
  if (isMissingColumn(error)) {
    // Before 041: only a name can be stored. Refuse rather than silently drop the details the user typed.
    if (details.institution || details.numberLast4 || details.kind !== "other") throw new Error("ยังเก็บประเภท ธนาคาร และเลขบัญชีไม่ได้ ต้องติดตั้ง migration 041 ก่อน");
    ({ error } = await supabase.from("financial_accounts").insert({ user_id: user.id, name: details.name }));
  }
  if (error) throw new Error(error.code === "23505" ? "มีบัญชีชื่อนี้แล้ว" : "เพิ่มบัญชีไม่สำเร็จ กรุณาลองใหม่");
}
export async function updateFinancialAccount(id: string, input: AccountDetails): Promise<void> {
  const details = cleanAccountDetails(input);
  const { supabase } = await context();
  const { error } = await supabase.from("financial_accounts").update({ name: details.name, ...detailColumns(details) }).eq("id", id);
  if (error) throw new Error(isMissingColumn(error) ? "ยังแก้ไขบัญชีไม่ได้ ต้องติดตั้ง migration 041 ก่อน" : error.code === "23505" ? "มีบัญชีชื่อนี้แล้ว" : "บันทึกบัญชีไม่สำเร็จ กรุณาลองใหม่");
}
/** Deletes an unused account, or hides one that has history. Needs migration 041. */
export async function removeFinancialAccount(id: string): Promise<"deleted" | "archived"> {
  const { supabase } = await context();
  const { data, error } = await supabase.rpc("remove_financial_account", { p_id: id });
  if (error) throw new Error(error.code === "PGRST202" || error.code === "42883" ? "ยังลบบัญชีไม่ได้ ต้องติดตั้ง migration 041 ก่อน" : "ลบบัญชีไม่สำเร็จ กรุณาลองใหม่");
  return data === "archived" ? "archived" : "deleted";
}
export async function restoreFinancialAccount(id: string): Promise<void> {
  const { supabase } = await context();
  const { error } = await supabase.from("financial_accounts").update({ archived_at: null }).eq("id", id);
  if (error) throw new Error("แสดงบัญชีกลับไม่สำเร็จ กรุณาลองใหม่");
}
export async function getAccountTransfers(): Promise<AccountTransfer[]> {
  const { supabase } = await context();
  const rows = await readAllRows<{ id: string; from_account_id: string; to_account_id: string; amount: number | string; transfer_date: string; expense_id: string | null; income_id: string | null }>((from, to) => supabase.from("account_transfers").select("*").order("transfer_date", { ascending: false }).order("id", { ascending: true }).range(from, to));
  return rows.map(r => ({ id: r.id, fromAccountId: r.from_account_id, toAccountId: r.to_account_id, amount: Number(r.amount), date: r.transfer_date, expenseId: r.expense_id, incomeId: r.income_id }));
}
export async function saveTransactionAnalysis(direction: "expense" | "income", id: string, category: string | null, accountId: string | null, balanceTreatment: TransactionAnalysis["balanceTreatment"] | null = null) {
  await rpc("save_transaction_analysis", { p_direction: direction, p_id: id, p_category: category, p_account_id: accountId, p_balance_treatment: balanceTreatment });
}
export async function recordRefund(expenseId: string, input: { incomeId: string } | { amount: number; date: string }) {
  await rpc("record_refund", { p_expense_id: expenseId, p_income_id: "incomeId" in input ? input.incomeId : null, p_amount: "amount" in input ? input.amount : null, p_date: "date" in input ? input.date : null });
}
export async function clearRefundLink(incomeId: string) { await rpc("clear_refund_link", { p_income_id: incomeId }); }
export async function recordAccountTransfer(from: string, to: string, amount: number, date: string, expenseId: string | null = null, incomeId: string | null = null) {
  await rpc("record_account_transfer", { p_from: from, p_to: to, p_amount: amount, p_date: date, p_expense_id: expenseId, p_income_id: incomeId });
}
export async function linkTransferLeg(transferId: string, direction: "expense" | "income", recordId: string) { await rpc("link_transfer_leg", { p_transfer_id: transferId, p_direction: direction, p_record_id: recordId }); }
export async function removeAccountTransfer(id: string) { await rpc("remove_account_transfer", { p_id: id }); }

export type CategoryRule = { id: string; direction: "expense" | "income"; match_text: string; category: string };
export async function getCategoryRules(): Promise<CategoryRule[]> {
  const { supabase } = await context();
  return readAllRows<CategoryRule>((from, to) => supabase.from("category_rules").select("id,direction,match_text,category").order("id").range(from, to));
}
export async function bulkCategorize(direction: "expense" | "income", ids: string[], category: string, remember: boolean): Promise<number> {
  return Number(await rpc("bulk_categorize", { p_direction: direction, p_ids: ids, p_category: category, p_remember: remember }));
}
export async function removeCategoryRule(id: string): Promise<void> { await rpc("remove_category_rule", { p_id: id }); }
