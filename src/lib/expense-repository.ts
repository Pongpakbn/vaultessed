// Expense data access against Supabase. The database boundary speaks
// snake_case; everything in the app keeps the camelCase domain types.
// Every function throws on failure — FinanceProvider decides how to
// fall back (it keeps the last known list and logs the error).

import { getSupabase } from "@/lib/supabase-client";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type {
  Expense,
  ExpenseInput,
  ExpenseSource,
  ExpenseStatus,
} from "@/types/finance";

/** Row shape of the `expenses` table (snake_case). */
type ExpenseRow = {
  id: string;
  user_id: string;
  amount: number | string;
  merchant_name: string | null;
  expense_date: string;
  category: string;
  payment_method: string | null;
  source: ExpenseSource;
  status: ExpenseStatus;
  note: string | null;
  created_at: string;
};

/** Insert/update payload (subset of columns, all optional). */
type ExpensePayload = {
  user_id?: string;
  amount?: number;
  merchant_name?: string | null;
  expense_date?: string;
  category?: string;
  payment_method?: string | null;
  source?: ExpenseSource;
  status?: ExpenseStatus;
  note?: string | null;
};

function mapRow(row: ExpenseRow): Expense {
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    merchantName: row.merchant_name,
    expenseDate: row.expense_date,
    category: row.category,
    paymentMethod: row.payment_method,
    source: row.source,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
  };
}

function toInsertPayload(values: ExpenseInput): ExpensePayload {
  return {
    user_id: MOCK_USER_ID,
    amount: values.amount,
    merchant_name: values.merchantName,
    expense_date: values.expenseDate,
    category: values.category,
    payment_method: values.paymentMethod,
    source: values.source,
    status: values.status,
    note: values.note,
  };
}

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<ExpenseInput>): ExpensePayload {
  const payload: ExpensePayload = {};
  if ("amount" in changes) payload.amount = changes.amount;
  if ("merchantName" in changes) payload.merchant_name = changes.merchantName;
  if ("expenseDate" in changes) payload.expense_date = changes.expenseDate;
  if ("category" in changes) payload.category = changes.category;
  if ("paymentMethod" in changes) {
    payload.payment_method = changes.paymentMethod;
  }
  if ("source" in changes) payload.source = changes.source;
  if ("status" in changes) payload.status = changes.status;
  if ("note" in changes) payload.note = changes.note;
  return payload;
}

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error("Supabase is not configured — check .env.local");
  }
  return supabase;
}

/** All expenses, newest first. */
export async function fetchExpenses(): Promise<Expense[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as ExpenseRow[]).map(mapRow);
}

/** Inserts one expense and returns the stored row. */
export async function createExpense(values: ExpenseInput): Promise<Expense> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("expenses")
    .insert(toInsertPayload(values))
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as ExpenseRow);
}

/**
 * Updates an expense with only the changed fields.
 * Returns the updated row, or null when there was nothing to change.
 */
export async function updateExpenseRow(
  id: string,
  changes: Partial<ExpenseInput>
): Promise<Expense | null> {
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("expenses")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as ExpenseRow);
}

/** Deletes an expense by id. */
export async function deleteExpenseRow(id: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw error;
}
