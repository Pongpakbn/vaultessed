import type { Expense, Income, TransactionAnalysis } from "../types/finance";

export const isInternalTransfer = (row: { analysis?: TransactionAnalysis }) => row.analysis?.kind === "transfer";
export const isRefund = (row: { analysis?: TransactionAnalysis }) => row.analysis?.kind === "refund";
export const expenseCategory = (row: Pick<Expense, "category" | "analysis">) => row.analysis?.category ?? row.category;
export const incomeCategory = (row: Pick<Income, "incomeType" | "analysis">) => row.analysis?.category ?? row.incomeType;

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
