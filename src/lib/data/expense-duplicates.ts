import { resolveAuthContext } from "./auth-context";
import { readAllRows } from "./read-all";
import { mapRow, type ExpenseRow } from "./expenses-core";
import type { Expense, ExpenseInput } from "@/types/finance";

/** Date and satang match is only a warning; the user decides whether both are real. */
export async function findExpenseDuplicates(input: Pick<ExpenseInput, "amount" | "expenseDate">, excludeId?: string): Promise<Expense[]> {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)) throw new Error("กรุณาตรวจยอดและวันที่ก่อนตรวจรายการซ้ำ");
  const ctx = await resolveAuthContext();
  if (!ctx.ok) throw new Error("กรุณาเข้าสู่ระบบก่อนตรวจรายการซ้ำ");
  const rows = await readAllRows<ExpenseRow>((from, to) => ctx.supabase.from("expenses").select("*")
    .eq("user_id", ctx.user.id).eq("expense_date", input.expenseDate).eq("amount", input.amount)
    .neq("status", "cancelled").order("id").range(from, to));
  return rows.filter(row => row.id !== excludeId).map(mapRow);
}
