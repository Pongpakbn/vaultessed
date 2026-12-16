import type { Expense, Income, TransactionAnalysis } from "../types/finance";

export const isInternalTransfer = (row: { analysis?: TransactionAnalysis }) => row.analysis?.kind === "transfer";
export const isRefund = (row: { analysis?: TransactionAnalysis }) => row.analysis?.kind === "refund";
export const expenseCategory = (row: Pick<Expense, "category" | "analysis">) => row.analysis?.category ?? row.category;
export const incomeCategory = (row: Pick<Income, "incomeType" | "analysis">) => row.analysis?.category ?? row.incomeType;

/**
 * Analysis block for an entry that was just created with an account. The create call returns the bare row, so without this
 * the list shows "ยังไม่ระบุบัญชี" until the next reload even though the account was saved.
 */
export function analysisForNewEntry(account: { id: string; name: string } | undefined): TransactionAnalysis | undefined {
  return account ? { category: null, kind: "normal", accountId: account.id, accountName: account.name, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null } : undefined;
}

/** A day-only entry cannot be ordered against a midday balance checkpoint. */
export function relationToBalance(row: {
  occurredAt?: string | null; statementOrigin?: { occurred_at?: string } | null; analysis?: TransactionAnalysis;
}, date: string, balanceAsOf: string, statedDay: string): "included" | "after" | "review" {
  if (date < statedDay) return "included";
  if (date > statedDay) return "after";
  const analysis = row.analysis;
  if (analysis?.balanceTreatment !== undefined && analysis.balanceTreatment !== "auto" && analysis.balanceAnchor && Date.parse(analysis.balanceAnchor) === Date.parse(balanceAsOf)) return analysis.balanceTreatment;
  const occurred = row.occurredAt ?? row.statementOrigin?.occurred_at;
  if (occurred && Number.isFinite(Date.parse(occurred))) return Date.parse(occurred) > Date.parse(balanceAsOf) ? "after" : "included";
  return "review";
}
