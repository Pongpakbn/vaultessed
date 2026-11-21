import type { SavingsGoal } from "@/types/finance";
import { resolveAuthContext } from "./auth-context";
import { readAllRows } from "./read-all";

// Savings goals (migration 037). Plain owner-only table: RLS limits every query to auth.uid().

/** Thrown when the database has not had migration 037 yet; the page shows install steps instead of an error. */
export class GoalsMigrationMissingError extends Error {
  constructor() {
    super("ยังไม่ได้ติดตั้ง migration 037 (เป้าหมายออม)");
    this.name = "GoalsMigrationMissingError";
  }
}

const isMissingTable = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === "42P01" || e?.code === "PGRST205" || /relation .*savings_goals.* does not exist|could not find the table/i.test(e?.message ?? "");
};

type GoalRow = { id: string; name: string; target_amount: number | string; saved_amount: number | string; target_date: string | null; is_archived: boolean };
const mapRow = (r: GoalRow): SavingsGoal => ({ id: r.id, name: r.name, targetAmount: Number(r.target_amount), savedAmount: Number(r.saved_amount), targetDate: r.target_date, isArchived: r.is_archived });

export type SavingsGoalInput = { name: string; targetAmount: number; savedAmount: number; targetDate: string | null };

const MAX = 100_000_000;
const isMoney = (value: number) => Number.isFinite(value) && Math.round(value * 100) === value * 100;

/** Same rules as the table's checks, in Thai, before a round trip. */
export function validateGoal(input: SavingsGoalInput): SavingsGoalInput {
  const name = input.name.trim();
  if (name.length < 1 || name.length > 60) throw new Error("ชื่อเป้าหมายต้องยาว 1–60 ตัวอักษร");
  if (!isMoney(input.targetAmount) || input.targetAmount <= 0 || input.targetAmount > MAX) throw new Error("เป้าหมายต้องมากกว่า 0 และไม่เกิน 100,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง");
  if (!isMoney(input.savedAmount) || input.savedAmount < 0 || input.savedAmount > MAX) throw new Error("เงินที่เก็บแล้วต้องไม่ติดลบ และไม่เกิน 100,000,000 บาท");
  if (input.targetDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) throw new Error("วันที่เป้าหมายไม่ถูกต้อง");
  return { ...input, name };
}

async function context() {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) throw new Error("กรุณาเข้าสู่ระบบก่อนจัดการเป้าหมายออม");
  return ctx;
}

function writeError(error: { code?: string; message?: string }): Error {
  if (isMissingTable(error)) return new GoalsMigrationMissingError();
  if (error.code === "23505") return new Error("มีเป้าหมายชื่อนี้แล้ว");
  return new Error("บันทึกเป้าหมายไม่สำเร็จ กรุณาลองใหม่");
}

export async function getSavingsGoals(): Promise<SavingsGoal[]> {
  const { supabase } = await context();
  try {
    const rows = await readAllRows<GoalRow>((from, to) => supabase.from("savings_goals").select("id,name,target_amount,saved_amount,target_date,is_archived").order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to));
    return rows.map(mapRow);
  } catch (error) {
    if (isMissingTable(error)) throw new GoalsMigrationMissingError();
    throw error;
  }
}

export async function createSavingsGoal(input: SavingsGoalInput): Promise<void> {
  const goal = validateGoal(input);
  const { supabase, user } = await context();
  const { error } = await supabase.from("savings_goals").insert({ user_id: user.id, name: goal.name, target_amount: goal.targetAmount, saved_amount: goal.savedAmount, target_date: goal.targetDate });
  if (error) throw writeError(error);
}

export async function updateSavingsGoal(id: string, input: SavingsGoalInput): Promise<void> {
  const goal = validateGoal(input);
  const { supabase } = await context();
  const { error } = await supabase.from("savings_goals").update({ name: goal.name, target_amount: goal.targetAmount, saved_amount: goal.savedAmount, target_date: goal.targetDate }).eq("id", id);
  if (error) throw writeError(error);
}

export async function setSavingsGoalArchived(id: string, isArchived: boolean): Promise<void> {
  const { supabase } = await context();
  const { error } = await supabase.from("savings_goals").update({ is_archived: isArchived }).eq("id", id);
  if (error) throw writeError(error);
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  const { supabase } = await context();
  const { error } = await supabase.from("savings_goals").delete().eq("id", id);
  if (error) throw writeError(error);
}
