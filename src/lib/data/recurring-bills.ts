// Recurring-bill data-access layer — the ONLY module allowed to query
// the recurring_bills table. Components talk to these functions, never
// to Supabase directly. Mirrors the expenses/incomes data layers.
//
// The database speaks snake_case (due_day, is_active, …); the app
// keeps the camelCase domain types from @/types/finance. Mapping
// happens only here.
//
// Auth model (mirrors the RLS policies in supabase/migrations/005):
//   • not configured      → RecurringBillsError "not_configured"
//   • no signed-in user   → RecurringBillsError "not_authenticated"
//   • row not found / not owned → RecurringBillsError "not_found"
//   • anything else       → RecurringBillsError "database"

import type { SupabaseClient } from "@supabase/supabase-js";
import { toBangkokISODate } from "@/lib/finance-calc";

import { resolveAuthContext } from "@/lib/data/auth-context";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import { MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { mapRow as mapExpenseRow, type ExpenseRow } from "@/lib/data/expenses-core";
import type { BillFrequency, BillInput, Expense, RecurringBill } from "@/types/finance";

// ---------- Errors ----------

export type RecurringBillsErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "not_found"
  | "invalid_input"
  | "database";

export class RecurringBillsError extends Error {
  readonly kind: RecurringBillsErrorKind;

  constructor(kind: RecurringBillsErrorKind, message: string) {
    super(message);
    this.name = "RecurringBillsError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to RecurringBillsError. */
export function isRecurringBillsError(
  error: unknown
): error is RecurringBillsError {
  return error instanceof RecurringBillsError;
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `recurring_bills` table. */
type RecurringBillRow = {
  id: string;
  user_id: string;
  name: string;
  amount: number | string;
  /** Missing on rows read before migration 024 — monthly. */
  frequency?: BillFrequency | null;
  due_day: number;
  due_month?: number | null;
  category: string;
  is_active: boolean;
  last_paid_due_date: string | null;
  created_at: string;
  updated_at: string;
};

/** Insert/update payload (subset of columns). */
type RecurringBillPayload = {
  user_id?: string;
  name?: string;
  amount?: number;
  frequency?: BillFrequency;
  due_day?: number;
  due_month?: number | null;
  category?: string;
  is_active?: boolean;
};

function mapRow(row: RecurringBillRow): RecurringBill {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    amount: Number(row.amount),
    frequency: row.frequency ?? "monthly",
    dueDay: row.due_day,
    dueMonth: row.due_month ?? null,
    category: row.category,
    isActive: row.is_active,
    lastPaidDueDate: row.last_paid_due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Builds a partial update payload containing only the changed fields. */
function toUpdatePayload(changes: Partial<BillInput>): RecurringBillPayload {
  const payload: RecurringBillPayload = {};
  if ("name" in changes) payload.name = changes.name;
  if ("amount" in changes) payload.amount = changes.amount;
  if ("frequency" in changes) payload.frequency = changes.frequency;
  if ("dueDay" in changes) payload.due_day = changes.dueDay;
  if ("dueMonth" in changes) payload.due_month = changes.dueMonth;
  if ("category" in changes) payload.category = changes.category;
  if ("isActive" in changes) payload.is_active = changes.isActive;
  return payload;
}

// ---------- Validation ----------

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(fields: Partial<BillInput>): void {
  if ("name" in fields && !fields.name?.trim()) {
    throw new RecurringBillsError("invalid_input", "name is required");
  }
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new RecurringBillsError(
      "invalid_input",
      "amount must be greater than 0"
    );
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    fields.amount > MAX_TRANSACTION_AMOUNT
  ) {
    throw new RecurringBillsError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    Math.round(fields.amount * 100) / 100 !== fields.amount
  ) {
    throw new RecurringBillsError(
      "invalid_input",
      "ระบุจำนวนเงินได้ไม่เกิน 2 ตำแหน่งทศนิยม"
    );
  }
  if ("dueDay" in fields) {
    const frequency = fields.frequency ?? "monthly";
    const maxDay = frequency === "weekly" ? 7 : 31;
    if (
      typeof fields.dueDay !== "number" ||
      !Number.isInteger(fields.dueDay) ||
      fields.dueDay < 1 ||
      fields.dueDay > maxDay
    ) {
      throw new RecurringBillsError(
        "invalid_input",
        frequency === "weekly"
          ? "วันในสัปดาห์ต้องอยู่ระหว่าง 1 (จันทร์) ถึง 7 (อาทิตย์)"
          : "วันที่ครบกำหนดต้องอยู่ระหว่าง 1–31"
      );
    }
  }
  if (fields.frequency === "yearly") {
    const month = fields.dueMonth;
    if (typeof month !== "number" || !Number.isInteger(month) || month < 1 || month > 12) {
      throw new RecurringBillsError("invalid_input", "บิลรายปีต้องระบุเดือน 1–12");
    }
  }
  if ("category" in fields && !fields.category?.trim()) {
    throw new RecurringBillsError("invalid_input", "category is required");
  }
}

// ---------- Context guard ----------

/**
 * Everything below needs (1) Supabase configured and (2) a signed-in
 * user — the RLS policies reject anything else, so we fail fast with
 * a clear error instead of a confusing empty result.
 */
async function requireAuthContext(): Promise<{
  supabase: SupabaseClient;
  userId: string;
}> {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new RecurringBillsError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Real recurring-bill CRUD requires a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

/** Wraps a PostgREST error as a database (or not-found) error. */
function toRecurringBillsError(error: unknown): RecurringBillsError {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new RecurringBillsError(
      "not_found",
      "Recurring bill not found (or not owned by the current user)"
    );
  }
  return new RecurringBillsError("database", describeError(error));
}

// ---------- Public API ----------

/** All own recurring bills, ordered by due day then name. */
export async function getRecurringBills(): Promise<RecurringBill[]> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("recurring_bills")
    .select("*")
    .order("due_day", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw toRecurringBillsError(error);
  return (data as RecurringBillRow[]).map(mapRow);
}

/** Inserts one recurring bill for the signed-in user. */
export async function createRecurringBill(
  input: BillInput
): Promise<RecurringBill> {
  assertValid(input);
  const { supabase, userId } = await requireAuthContext();

  const { data, error } = await supabase
    .from("recurring_bills")
    .insert({
      user_id: userId, // must equal auth.uid() — enforced again by RLS
      name: input.name,
      amount: input.amount,
      frequency: input.frequency,
      due_day: input.dueDay,
      due_month: input.frequency === "yearly" ? input.dueMonth : null,
      category: input.category,
      is_active: input.isActive,
    })
    .select("*")
    .single();
  if (error) throw toRecurringBillsError(error);
  return mapRow(data as RecurringBillRow);
}

/**
 * Updates a recurring bill with only the changed fields, filtered by
 * BOTH id and user ownership. Returns the updated row, or null when
 * there was nothing to change.
 */
export async function updateRecurringBill(
  id: string,
  changes: Partial<BillInput>
): Promise<RecurringBill | null> {
  assertValid(changes);
  const payload = toUpdatePayload(changes);
  if (Object.keys(payload).length === 0) return null;

  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("recurring_bills")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never update unfiltered
    .select("*")
    .single();
  if (error) throw toRecurringBillsError(error);
  return mapRow(data as RecurringBillRow);
}

/**
 * Toggles a bill's active flag — same ownership-filtered update as
 * updateRecurringBill (RLS re-checks auth.uid() = user_id).
 */
export async function toggleRecurringBill(
  id: string,
  isActive: boolean
): Promise<RecurringBill> {
  const updated = await updateRecurringBill(id, { isActive });
  if (!updated) {
    throw new RecurringBillsError("invalid_input", "Nothing to toggle");
  }
  return updated;
}

/**
 * Deletes a recurring bill, filtered by BOTH id and user ownership.
 * Throws not_found when the row does not exist (or is not owned).
 */
export async function deleteRecurringBill(id: string): Promise<void> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("recurring_bills")
    .delete()
    .eq("id", id)
    .eq("user_id", userId) // ownership filter — never delete unfiltered
    .select("*");
  if (error) throw toRecurringBillsError(error);
  if (!data || data.length === 0) {
    throw new RecurringBillsError(
      "not_found",
      "Recurring bill not found (or not owned by the current user)"
    );
  }
}

// ---------- Payments ----------

/**
 * Pays one occurrence of a bill: records it as a confirmed expense and
 * marks that due date (and every earlier one) paid, in one database
 * transaction (pay_recurring_bill, migration 017). Paying the same
 * occurrence twice fails with "already_paid" instead of a second
 * expense.
 */
export async function payRecurringBill(
  id: string,
  dueDate: string
): Promise<Expense> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase.rpc("pay_recurring_bill", {
    p_bill_id: id,
    p_due_date: dueDate,
  });
  if (error) {
    if (error.message.includes("already_paid")) {
      throw new RecurringBillsError("invalid_input", "บิลงวดนี้บันทึกว่าจ่ายแล้ว");
    }
    if (error.message.includes("bill_not_found")) {
      throw new RecurringBillsError(
        "not_found",
        "Recurring bill not found (or not owned by the current user)"
      );
    }
    throw toRecurringBillsError(error);
  }
  return mapExpenseRow(data as ExpenseRow);
}

export type BillPaymentInput =
  | { kind: "existing"; expenseId: string }
  | { kind: "new"; amount: number; paidOn: string };

export async function recordBillPayment(id: string, dueDate: string, input: BillPaymentInput): Promise<Expense> {
  if (input.kind === "new" && (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 10_000_000 || Math.round(input.amount * 100) / 100 !== input.amount || !/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn))) throw new RecurringBillsError("invalid_input", "กรุณาตรวจสอบยอดและวันที่จ่ายจริง");
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase.rpc("record_bill_payment", {
    p_bill_id: id, p_due_date: dueDate,
    p_amount: input.kind === "new" ? input.amount : null,
    p_paid_on: input.kind === "new" ? input.paidOn : null,
    p_expense_id: input.kind === "existing" ? input.expenseId : null,
  });
  if (error) {
    const message = error.message.includes("already_paid") ? "บิลงวดนี้บันทึกว่าจ่ายแล้ว"
      : /expense_already_linked|expense_not_available|23505/.test(error.message + error.code) ? "รายจ่ายนี้ถูกใช้กับบิลแล้ว หรือไม่ใช่รายการยืนยันของคุณ"
      : error.message.includes("invalid_payment") ? "กรุณาตรวจสอบยอดและวันที่จ่ายจริง"
      : "บันทึกการจ่ายไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและ migration 032";
    throw new RecurringBillsError("invalid_input", message);
  }
  return mapExpenseRow(data as ExpenseRow);
}

export async function getBillPaymentCandidates(billId: string, dueDate: string): Promise<Expense[]> {
  if (!/^[a-f0-9-]{36}$/i.test(billId)) throw new RecurringBillsError("invalid_input", "ไม่พบบิลนี้");
  const { supabase } = await requireAuthContext();
  const from = new Date(Date.parse(`${dueDate}T00:00:00Z`) - 31 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(Date.parse(`${dueDate}T00:00:00Z`) + 31 * 86_400_000).toISOString().slice(0, 10);
  const today = toBangkokISODate(new Date());
  const { data, error } = await supabase.from("expenses").select("*").eq("status", "confirmed").or(`recurring_bill_id.is.null,recurring_bill_id.eq.${billId}`).gte("expense_date", from).lte("expense_date", to < today ? to : today).order("expense_date", { ascending: false }).limit(200);
  if (error) throw toRecurringBillsError(error);
  const rows = data as ExpenseRow[];
  if (!rows.length) return [];
  const linked = await supabase.from("bill_payments").select("expense_id").in("expense_id", rows.map(r => r.id));
  if (linked.error) throw toRecurringBillsError(linked.error);
  const used = new Set((linked.data as { expense_id: string }[]).map(r => r.expense_id));
  return rows.filter(r => !used.has(r.id)).map(mapExpenseRow);
}

// ---------- Payment history ----------

/** One recorded payment of a bill (an expense linked by migration 025). */
export type BillPayment = {
  expenseId: string;
  /** Date the payment was recorded as an expense. */
  paidOn: string;
  /** The occurrence it paid, read from the note; null if edited away. */
  dueDate: string | null;
  amount: number;
  source: Expense["source"];
  status: Expense["status"];
};

/** The occurrence date in a note written by pay_recurring_bill. */
export function billPaymentDueDate(note: string | null): string | null {
  return note?.match(/^จ่ายบิลประจำ งวด (\d{4}-\d{2}-\d{2})$/)?.[1] ?? null;
}

/** The bill's recorded payments, newest first (at most `limit`). */
export async function getBillPayments(
  billId: string,
  limit = 24
): Promise<BillPayment[]> {
  const { supabase } = await requireAuthContext();
  const { data: links, error: linkError } = await supabase.from("bill_payments").select("expense_id,due_date").eq("bill_id", billId).order("due_date", { ascending: false }).limit(limit);
  if (linkError) throw toRecurringBillsError(linkError);
  const payments = links as { expense_id: string; due_date: string }[];
  if (!payments.length) return [];
  const { data, error } = await supabase.from("expenses").select("id,expense_date,note,amount,source,status").in("id", payments.map(p => p.expense_id)).order("expense_date", { ascending: false });
  if (error) throw toRecurringBillsError(error);
  return (
    data as Pick<ExpenseRow, "id" | "expense_date" | "note" | "amount" | "source" | "status">[]
  ).map((row) => ({
    expenseId: row.id,
    paidOn: row.expense_date,
      dueDate: payments.find(p => p.expense_id === row.id)?.due_date ?? null,
    amount: Number(row.amount),
    source: row.source,
    status: row.status,
  }));
}
