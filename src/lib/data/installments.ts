import { resolveAuthContext } from "./auth-context";
import { validateInstallmentTerms, type InstallmentState, type InstallmentTerm } from "../installments";
import { loadInstallmentState, installmentError } from "./installments-core";
export { loadInstallmentState } from "./installments-core";

async function context() {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) throw new Error("กรุณาเข้าสู่ระบบก่อนจัดการภาระผ่อน");
  return ctx;
}

export async function getInstallments(): Promise<InstallmentState> {
  const ctx = await context();
  return loadInstallmentState(ctx.supabase, ctx.user.id);
}

export async function saveInstallmentPlan(id: string | null, name: string, terms: InstallmentTerm[], isActive = true, accountId: string | null = null): Promise<void> {
  validateInstallmentTerms(terms);
  if (!name.trim() || name.trim().length > 100) throw new Error("กรุณาระบุชื่อแผนไม่เกิน 100 ตัวอักษร");
  const ctx = await context();
  const args = { p_id: id, p_name: name.trim(), p_terms: terms, p_active: isActive };
  let { error } = await ctx.supabase.rpc("save_installment_plan", { ...args, p_account_id: accountId });
  // Before migration 047 only the four-argument version exists: fine for a plan without an account.
  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    if (accountId) throw new Error("ยังผูกแผนผ่อนกับบัญชีไม่ได้ ต้องติดตั้ง migration 047 ก่อน");
    ({ error } = await ctx.supabase.rpc("save_installment_plan", args));
  }
  if (error) throw installmentError(error);
}

export async function linkInstallmentPayment(planId: string, dueDate: string, expenseId: string): Promise<void> {
  const ctx = await context();
  const { error } = await ctx.supabase.rpc("link_installment_payment", { p_plan_id: planId, p_due_date: dueDate, p_expense_id: expenseId });
  if (error) throw installmentError(error);
}

export async function reconcileInstallmentPayment(planId: string, dueDate: string, expenseId: string, expectedAmount: number, actualAmount: number): Promise<void> {
  const ctx = await context();
  const { error } = await ctx.supabase.rpc("reconcile_installment_payment", { p_plan_id: planId, p_due_date: dueDate, p_expense_id: expenseId, p_expected_amount: expectedAmount, p_actual_amount: actualAmount });
  if (error) throw installmentError(error);
}

export async function unlinkInstallmentPayment(paymentId: string): Promise<void> {
  const ctx = await context();
  const { error } = await ctx.supabase.rpc("unlink_installment_payment", { p_payment_id: paymentId });
  if (error) throw installmentError(error);
}
