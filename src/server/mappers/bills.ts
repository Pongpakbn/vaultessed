import type { BillFrequency, BillPaidPeriod, RecurringBill } from "../../types/finance";

export type BillRow = {
  id: string; user_id: string; name: string; amount: number | string; frequency?: BillFrequency | null; due_day: number; due_month?: number | null;
  category: string; is_active: boolean; last_paid_due_date: string | null; settled_through?: string | null; account_id?: string | null; card_account_id?: string | null; created_at: string; updated_at: string;
};

/** Columns from migrations an older database lacks are absent from the row: monthly, no accounts, no paid periods. */
export const mapBillRow = (row: BillRow, paidPeriods: BillPaidPeriod[]): RecurringBill => ({
  id: row.id, userId: row.user_id, name: row.name, amount: Number(row.amount), frequency: row.frequency ?? "monthly", dueDay: row.due_day,
  dueMonth: row.due_month ?? null, category: row.category, isActive: row.is_active, lastPaidDueDate: row.last_paid_due_date,
  ...(row.settled_through === undefined ? {} : { settledThrough: row.settled_through, paidPeriods }),
  accountId: row.account_id ?? null, cardAccountId: row.card_account_id ?? null, createdAt: row.created_at, updatedAt: row.updated_at,
});
