import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows } from "./read-all";
import { validateInstallmentTerms, type InstallmentState, type InstallmentTerm } from "../installments";

type PlanRow = { id: string; name: string; is_active: boolean; terms: InstallmentTerm[]; /** Missing before migration 047. */ account_id?: string | null };
type PaymentRow = { id: string; plan_id: string; due_date: string; expense_id: string };

export function installmentError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? "");
  const code = String((error as { code?: string })?.code ?? "");
  if (/PGRST202|42883/.test(code) || /Could not find.*reconcile_installment_payment/.test(message)) return new Error("ยังเชื่อมยอดต่างจากแผนไม่ได้ กรุณาติดตั้ง migration 036 แล้วลองใหม่");
  if (/installment_changed/.test(message)) return new Error("ยอดแผนหรือรายการชำระเปลี่ยนแล้ว กรุณาปิดหน้าต่างและโหลดหน้าใหม่ก่อนยืนยันอีกครั้ง");
  if (/42P01|PGRST205/.test(code) || /does not exist|Could not find.*installment_(plans|payments)/.test(message)) return new Error("ยังโหลดภาระผ่อนไม่ได้ กรุณาตรวจการเชื่อมต่อและติดตั้ง migration 035 ก่อนใช้เวอร์ชันนี้");
  if (/paid_term_locked/.test(message)) return new Error("แก้ยอดหรือวันของงวดที่เชื่อมการจ่ายแล้วไม่ได้ ให้ยกเลิกการเชื่อมก่อน");
  if (/installment_plans_name_idx/.test(message)) return new Error("มีแผนชื่อนี้แล้ว กรุณาแก้ยอดรายเดือนในแผนเดิม");
  if (/amount_mismatch/.test(message)) return new Error("ยอด Statement ไม่ตรงกับงวด กรุณาแก้ยอดงวดให้ตรงกับใบแจ้งหนี้ Shopee ก่อนเชื่อม");
  if (code === "23505" || /expense_not_available|already_linked/.test(message)) return new Error("รายการหรืองวดนี้ถูกใช้แล้ว เป็นเงินโอน หรือยังไม่ใช่รายจ่ายยืนยันของคุณ");
  if (/account_not_found/.test(message)) return new Error("ไม่พบบัญชีนี้ กรุณาเลือกบัญชีใหม่");
  if (/installment_not_found/.test(message)) return new Error("ไม่พบงวดที่เปิดติดตาม กรุณาโหลดแผนใหม่ก่อนเชื่อมยอด");
  if (/invalid_installment/.test(message)) return new Error("ข้อมูลแผนไม่ถูกต้อง กรุณาตรวจชื่อ วันครบกำหนด และยอดแต่ละงวด");
  return new Error(message || "บันทึกภาระผ่อนไม่สำเร็จ กรุณาลองใหม่");
}

/** Shared with cash-safety calculations; every page is required, no partial totals. */
export async function loadInstallmentState(client: SupabaseClient, userId: string | null): Promise<InstallmentState> {
  async function read<T>(table: string): Promise<T[]> {
    return readAllRows<T>((from, to) => {
      let query = client.from(table).select("*");
      if (userId) query = query.eq("user_id", userId);
      return query.order("id").range(from, to);
    });
  }
  try {
    const [plans, payments] = await Promise.all([read<PlanRow>("installment_plans"), read<PaymentRow>("installment_payments")]);
    const mapped = plans.map(plan => ({ id: plan.id, name: plan.name, isActive: plan.is_active, terms: plan.terms, accountId: plan.account_id ?? null }));
    mapped.forEach(plan => validateInstallmentTerms(plan.terms));
    return { plans: mapped, payments: payments.map(payment => ({ id: payment.id, planId: payment.plan_id, dueDate: payment.due_date, expenseId: payment.expense_id })) };
  } catch (error) { throw installmentError(error); }
}
