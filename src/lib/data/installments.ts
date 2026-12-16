import { api, ApiError, toApiError } from "@/lib/api-client";
import { validateInstallmentTerms, type InstallmentState, type InstallmentTerm } from "../installments";
import { installmentError } from "./installments-core";
export { loadInstallmentState } from "./installments-core";

// Every call goes to the Hono API, which runs it as the signed-in user in one transaction. A failed call keeps the
// database's own error (message token + SQLSTATE) so installmentError can word it as before.
async function call<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) throw new Error("กรุณาเข้าสู่ระบบก่อนจัดการภาระผ่อน");
      if (error.message === "needs_047") throw new Error("ยังผูกแผนผ่อนกับบัญชีไม่ได้ ต้องติดตั้ง migration 047 ก่อน");
      throw installmentError({ message: error.message, code: error.pgCode ?? (error.status === 409 ? "23505" : "") });
    }
    throw new Error("เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่");
  }
}
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

export async function getInstallments(): Promise<InstallmentState> {
  const state = await call(async () => (await ok(await api.installments.$get())).json()) as InstallmentState;
  try { state.plans.forEach(plan => validateInstallmentTerms(plan.terms)); } catch (error) { throw installmentError(error); }
  return state;
}

export async function saveInstallmentPlan(id: string | null, name: string, terms: InstallmentTerm[], isActive = true, accountId: string | null = null): Promise<void> {
  validateInstallmentTerms(terms);
  if (!name.trim() || name.trim().length > 100) throw new Error("กรุณาระบุชื่อแผนไม่เกิน 100 ตัวอักษร");
  await call(async () => { await ok(await api.installments.plans.$post({ json: { id, name: name.trim(), terms, isActive, accountId } })); });
}

export async function linkInstallmentPayment(planId: string, dueDate: string, expenseId: string): Promise<void> {
  await call(async () => { await ok(await api.installments.payments.$post({ json: { planId, dueDate, expenseId } })); });
}

export async function reconcileInstallmentPayment(planId: string, dueDate: string, expenseId: string, expectedAmount: number, actualAmount: number): Promise<void> {
  await call(async () => { await ok(await api.installments.payments.reconcile.$post({ json: { planId, dueDate, expenseId, expectedAmount, actualAmount } })); });
}

export async function unlinkInstallmentPayment(paymentId: string): Promise<void> {
  await call(async () => { await ok(await api.installments.payments[":id"].$delete({ param: { id: paymentId } })); });
}
