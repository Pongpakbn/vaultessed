import type { AccountKind, AccountTransfer, FinancialAccount } from "../../types/finance";

export type AccountRow = { id: string; name: string; opening_balance?: number | string | null; opening_balance_date?: string | null; kind?: AccountKind; institution?: string | null; number_last4?: string | null; archived_at?: string | null; is_default?: boolean; statement_day?: number | null; due_day?: number | null };
export type TransferRow = { id: string; from_account_id: string; to_account_id: string; amount: number | string; transfer_date: string; expense_id: string | null; income_id: string | null };

/** Columns a migration has not added yet are simply absent (to_jsonb lists only what exists), so older databases still list. */
export function mapAccountRow(r: AccountRow): FinancialAccount {
  return {
    id: r.id, name: r.name,
    openingBalance: r.opening_balance == null ? null : Number(r.opening_balance), openingBalanceDate: r.opening_balance_date ?? null,
    ...(r.kind ? { kind: r.kind, institution: r.institution ?? null, numberLast4: r.number_last4 ?? null, archivedAt: r.archived_at ?? null } : {}),
    ...(r.is_default !== undefined ? { isDefault: r.is_default } : {}),
    ...(r.statement_day !== undefined ? { statementDay: r.statement_day, dueDay: r.due_day ?? null } : {}),
  };
}

export const mapTransferRow = (r: TransferRow): AccountTransfer =>
  ({ id: r.id, fromAccountId: r.from_account_id, toAccountId: r.to_account_id, amount: Number(r.amount), date: r.transfer_date, expenseId: r.expense_id, incomeId: r.income_id });
