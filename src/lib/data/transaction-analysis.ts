import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";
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
export async function getFinancialAccounts(): Promise<FinancialAccount[]> {
  const { supabase } = await context();
  return readAllRows<FinancialAccount>((from, to) => supabase.from("financial_accounts").select("id,name").order("id", { ascending: true }).range(from, to));
}
export async function createFinancialAccount(name: string): Promise<void> {
  if (!name.trim() || name.trim().length > 60) throw new Error("ชื่อบัญชีต้องยาว 1–60 ตัวอักษร");
  const { supabase, user } = await context();
  const { error } = await supabase.from("financial_accounts").insert({ user_id: user.id, name: name.trim() });
  if (error) throw new Error("เพิ่มบัญชีไม่สำเร็จ ชื่ออาจซ้ำหรือยังไม่ติดตั้ง migration 033");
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
