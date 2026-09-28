// Recurring bill data access against Supabase.

import { getSupabase } from "@/lib/supabase-client";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { BillInput, RecurringBill } from "@/types/finance";

type BillRow = {
  id: string;
  user_id: string;
  name: string;
  amount: number | string;
  due_day: number;
  category: string;
  is_active: boolean;
};

type BillPayload = {
  user_id?: string;
  name?: string;
  amount?: number;
  due_day?: number;
  category?: string;
  is_active?: boolean;
};

function mapRow(row: BillRow): RecurringBill {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    amount: Number(row.amount),
    dueDay: row.due_day,
    category: row.category,
    isActive: row.is_active,
  };
}

function toUpdatePayload(changes: Partial<BillInput>): BillPayload {
  const payload: BillPayload = {};
  if ("name" in changes) payload.name = changes.name;
  if ("amount" in changes) payload.amount = changes.amount;
  if ("dueDay" in changes) payload.due_day = changes.dueDay;
  if ("category" in changes) payload.category = changes.category;
  if ("isActive" in changes) payload.is_active = changes.isActive;
  return payload;
}

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured — check .env.local");
  return supabase;
}

/** All recurring bills ordered by due day. */
export async function fetchBills(): Promise<RecurringBill[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("recurring_bills")
    .select("*")
    .order("due_day", { ascending: true });
  if (error) throw error;
  return (data as BillRow[]).map(mapRow);
}

export async function createBill(values: BillInput): Promise<RecurringBill> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("recurring_bills")
    .insert({
      user_id: MOCK_USER_ID,
      name: values.name,
      amount: values.amount,
      due_day: values.dueDay,
      category: values.category,
      is_active: values.isActive,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as BillRow);
}

export async function updateBillRow(
  id: string,
  changes: Partial<BillInput>
): Promise<RecurringBill | null> {
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("recurring_bills")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data as BillRow);
}

export async function deleteBillRow(id: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from("recurring_bills").delete().eq("id", id);
  if (error) throw error;
}
