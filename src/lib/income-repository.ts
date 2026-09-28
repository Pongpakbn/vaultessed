// Income data access against Supabase (snake_case at the DB boundary).
// Every function throws on failure — FinanceProvider decides the fallback.

import { getSupabase } from "@/lib/supabase-client";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Income, IncomeInput } from "@/types/finance";

type IncomeRow = {
  id: string;
  user_id: string;
  amount: number | string;
  income_date: string;
  income_type: string;
  source: string;
  note: string | null;
  created_at: string;
};

type IncomePayload = {
  user_id?: string;
  amount?: number;
  income_date?: string;
  income_type?: string;
  source?: string;
  note?: string | null;
};

function mapRow(row: IncomeRow): Income {
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    incomeDate: row.income_date,
    incomeType: row.income_type,
    source: row.source,
    note: row.note,
    createdAt: row.created_at,
  };
}

function toUpdatePayload(changes: Partial<IncomeInput>): IncomePayload {
  const payload: IncomePayload = {};
  if ("amount" in changes) payload.amount = changes.amount;
  if ("incomeDate" in changes) payload.income_date = changes.incomeDate;
  if ("incomeType" in changes) payload.income_type = changes.incomeType;
  if ("source" in changes) payload.source = changes.source;
  if ("note" in changes) payload.note = changes.note;
  return payload;
}

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured — check .env.local");
  return supabase;
}

/** All incomes, newest first. */
export async function fetchIncomes(): Promise<Income[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("incomes")
    .select("*")
    .order("income_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as IncomeRow[]).map(mapRow);
}

export async function createIncome(values: IncomeInput): Promise<Income> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("incomes")
    .insert({
      user_id: MOCK_USER_ID,
      amount: values.amount,
      income_date: values.incomeDate,
      income_type: values.incomeType,
      source: values.source,
      note: values.note,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as IncomeRow);
}

export async function updateIncomeRow(
  id: string,
  changes: Partial<IncomeInput>
): Promise<Income | null> {
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("incomes")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as IncomeRow);
}

export async function deleteIncomeRow(id: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from("incomes").delete().eq("id", id);
  if (error) throw error;
}
