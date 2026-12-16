import type { Expense, Income, TransactionAnalysis } from "../../types/finance";

// Rows arrive as `to_jsonb(row)`: snake_case keys, numerics as numbers, timestamps as ISO strings (the shape PostgREST used).

export type ExpenseRow = {
  id: string; user_id: string; amount: number | string; merchant_name: string | null; expense_date: string; category: string;
  payment_method: string | null; source: Expense["source"]; status: Expense["status"]; note: string | null;
  ai_confidence: number | string | null; created_at: string; updated_at: string; statement_origin?: Expense["statementOrigin"]; occurred_at?: string | null;
};
export type IncomeRow = {
  id: string; user_id: string; amount: number | string; income_date: string; income_type: string; source: string; note: string | null;
  created_at: string; updated_at: string; statement_origin?: Income["statementOrigin"]; occurred_at?: string | null;
};
export type AnalysisRow = {
  id: string; expense_id: string | null; income_id: string | null; analysis_category: string | null; kind: TransactionAnalysis["kind"];
  account_id: string | null; account_name: string | null; transfer_id: string | null; refund_expense_id: string | null; refund_category: string | null;
  balance_treatment: TransactionAnalysis["balanceTreatment"]; balance_anchor: string | null;
};

export const mapExpenseRow = (row: ExpenseRow): Expense => ({
  id: row.id,
  userId: row.user_id,
  amount: Number(row.amount),
  merchantName: row.merchant_name,
  expenseDate: row.expense_date,
  category: row.category,
  paymentMethod: row.payment_method,
  source: row.source,
  ...(row.statement_origin ? { statementOrigin: row.statement_origin } : {}),
  ...(row.occurred_at ? { occurredAt: row.occurred_at } : {}),
  status: row.status,
  note: row.note,
  aiConfidence: row.ai_confidence != null ? Number(row.ai_confidence) : null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapIncomeRow = (row: IncomeRow): Income => ({
  id: row.id,
  userId: row.user_id,
  amount: Number(row.amount),
  incomeDate: row.income_date,
  incomeType: row.income_type,
  source: row.source,
  ...(row.statement_origin ? { statementOrigin: row.statement_origin } : {}),
  ...(row.occurred_at ? { occurredAt: row.occurred_at } : {}),
  note: row.note,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapAnalysisRow = (r: AnalysisRow): TransactionAnalysis => ({
  category: r.analysis_category, kind: r.kind, accountId: r.account_id, accountName: r.account_name, transferId: r.transfer_id,
  refundExpenseId: r.refund_expense_id, refundCategory: r.refund_category, balanceTreatment: r.balance_treatment, balanceAnchor: r.balance_anchor,
});

/** Statement records are read-only: the importer's rows, and the first importer's rows from before migration 031. */
export function isStatementRecord(row: { source: string; statementOrigin?: unknown; id: string; note: string | null }): boolean {
  return (row.source.startsWith("import_") && row.source !== "import_csv") || !!row.statementOrigin ||
    (row.source === "web" && row.id[14] === "5" && !!row.note?.startsWith("SCB Statement · "));
}
