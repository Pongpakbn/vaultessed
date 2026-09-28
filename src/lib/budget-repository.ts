// Budget data access against Supabase.

import { getSupabase } from "@/lib/supabase-client";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Budget, BudgetInput } from "@/types/finance";

type BudgetRow = {
  id: string;
  user_id: string;
  category: string;
  month_start: string;
  amount: number | string;
};

type BudgetPayload = {
  user_id?: string;
  category?: string;
  month_start?: string;
  amount?: number;
};

function mapRow(row: BudgetRow): Budget {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    monthStart: row.month_start,
    amount: Number(row.amount),
  };
}

function toUpdatePayload(changes: Partial<BudgetInput>): BudgetPayload {
  const payload: BudgetPayload = {};
  if ("category" in changes) payload.category = changes.category;
  if ("monthStart" in changes) payload.month_start = changes.monthStart;
  if ("amount" in changes) payload.amount = changes.amount;
  return payload;
}

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured — check .env.local");
  return supabase;
}

/** All budgets, newest month first. */
export async function fetchBudgets(): Promise<Budget[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("budgets")
    .select("*")
    .order("month_start", { ascending: false });
  if (error) throw error;
  return (data as BudgetRow[]).map(mapRow);
}

export async function createBudget(values: BudgetInput): Promise<Budget> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("budgets")
    .insert({
      user_id: MOCK_USER_ID,
      category: values.category,
      month_start: values.monthStart,
      amount: values.amount,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as BudgetRow);
}

export async function updateBudgetRow(
  id: string,
  changes: Partial<BudgetInput>
): Promise<Budget | null> {
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("budgets")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as BudgetRow);
}

export async function deleteBudgetRow(id: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from("budgets").delete().eq("id", id);
  if (error) throw error;
}
