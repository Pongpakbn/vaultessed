import type { BillChange, BillCreate, BillPaymentIn, InstallmentPlanIn } from "../../domain/schemas/bills";
import type { Scope } from "../db/user-scope";
import * as repo from "../repositories/bills.repo";

/** Recurring bills, their payments and installment plans; each call is one transaction as the signed-in user. */
export function createBillsService(scope: Scope) {
  return {
    listBills: (u: string) => scope(u, (tx) => repo.listBills(tx, u)),
    createBill: (u: string, input: BillCreate) => scope(u, (tx) => repo.createBill(tx, u, input)),
    updateBill: (u: string, id: string, patch: BillChange) => scope(u, (tx) => repo.updateBill(tx, u, id, patch)),
    deleteBill: (u: string, id: string) => scope(u, (tx) => repo.deleteBill(tx, u, id)),
    recordPayment: (u: string, id: string, input: BillPaymentIn) => scope(u, (tx) => repo.recordBillPayment(tx, id, input)),
    paymentCandidates: (u: string, id: string, dueDate: string, bill: { accountId?: string; cardAccountId?: string }) => scope(u, (tx) => repo.billPaymentCandidates(tx, u, id, dueDate, bill)),
    payments: (u: string, id: string, limit: number) => scope(u, (tx) => repo.billPayments(tx, u, id, limit)),

    installmentState: (u: string) => scope(u, (tx) => repo.installmentState(tx, u)),
    savePlan: (u: string, input: InstallmentPlanIn) => scope(u, (tx) => repo.saveInstallmentPlan(tx, input)),
    linkPayment: (u: string, planId: string, dueDate: string, expenseId: string) => scope(u, (tx) => repo.linkInstallmentPayment(tx, planId, dueDate, expenseId)),
    reconcilePayment: (u: string, planId: string, dueDate: string, expenseId: string, expected: number, actual: number) => scope(u, (tx) => repo.reconcileInstallmentPayment(tx, planId, dueDate, expenseId, expected, actual)),
    unlinkPayment: (u: string, paymentId: string) => scope(u, (tx) => repo.unlinkInstallmentPayment(tx, paymentId)),
  };
}
export type BillsService = ReturnType<typeof createBillsService>;
