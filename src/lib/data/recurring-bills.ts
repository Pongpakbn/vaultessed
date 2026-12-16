// Recurring-bill data-access layer — the ONLY module allowed to query
// the recurring_bills table. Components talk to these functions, never
// to Supabase directly. Mirrors the expenses/incomes data layers.
//
// The database speaks snake_case (due_day, is_active, …); the app
// keeps the camelCase domain types from @/types/finance. Mapping
// happens only here.
//
// Every call goes to the Hono API (src/server), which runs it as the signed-in user in one transaction.
// Auth model:
//   • not configured      → RecurringBillsError "not_configured"
//   • no signed-in user   → RecurringBillsError "not_authenticated"
//   • row not found / not owned → RecurringBillsError "not_found"
//   • anything else       → RecurringBillsError "database"

import { accountWriteError } from "@/lib/account-kinds";

import { api, ApiError, toApiError } from "@/lib/api-client";
import { MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import type { BillInput, Expense, RecurringBill } from "@/types/finance";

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

// ---------- API errors ----------

/** Converts a failed API call into RecurringBillsError; `describe` may give a friendlier message for a database failure. */
async function call<T>(fn: () => Promise<T>, describe?: (error: ApiError) => string | null): Promise<T> {
  try { return await fn(); } catch (error) {
    if (!(error instanceof ApiError)) throw new RecurringBillsError("database", error instanceof Error ? error.message : "request failed");
    if (error.status === 401) throw new RecurringBillsError("not_authenticated", "Real recurring-bill CRUD requires a signed-in user (auth session missing)");
    if (error.status === 404) throw new RecurringBillsError("not_found", "Recurring bill not found (or not owned by the current user)");
    const friendly = describe?.(error);
    if (friendly) throw new RecurringBillsError("invalid_input", friendly);
    throw new RecurringBillsError(error.status === 400 ? "invalid_input" : "database", error.message);
  }
}
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

/** Errors that come from the bill's accounts (migration 047). */
function billAccountMessage(error: ApiError): string | null {
  if (error.pgCode === "42703" || error.pgCode === "PGRST204" || /column .*(account_id|card_account_id).* does not exist/i.test(error.message)) return "ยังผูกบิลกับบัญชีไม่ได้ ต้องติดตั้ง migration 047 ก่อน";
  if (/account_not_found/.test(error.message)) return "ไม่พบบัญชีนี้ กรุณาเลือกบัญชีใหม่";
  if (/card_account_invalid/.test(error.message)) return "บัตรที่เลือกต้องเป็นบัญชีประเภทบัตรเครดิต";
  return null;
}

const bill = (input: Partial<BillInput>) => ({ ...input, ...("accountId" in input ? { accountId: input.accountId ?? null } : {}), ...("cardAccountId" in input ? { cardAccountId: input.cardAccountId ?? null } : {}) });

// ---------- Public API ----------

/** All own recurring bills, ordered by due day then name. */
export async function getRecurringBills(): Promise<RecurringBill[]> {
  return call(async () => (await (await ok(await api.bills.$get())).json()) as RecurringBill[]);
}

/** Inserts one recurring bill for the signed-in user. */
export async function createRecurringBill(input: BillInput): Promise<RecurringBill> {
  assertValid(input);
  return call(async () => (await (await ok(await api.bills.$post({ json: bill(input) as never }))).json()) as RecurringBill, billAccountMessage);
}

/** Updates a recurring bill with only the changed fields. Returns the updated row, or null when there was nothing to change. */
export async function updateRecurringBill(id: string, changes: Partial<BillInput>): Promise<RecurringBill | null> {
  assertValid(changes);
  if (Object.keys(changes).length === 0) return null;
  return call(async () => (await (await ok(await api.bills[":id"].$patch({ param: { id }, json: bill(changes) as never }))).json()) as RecurringBill | null, billAccountMessage);
}

/** Toggles a bill's active flag — same update as updateRecurringBill. */
export async function toggleRecurringBill(id: string, isActive: boolean): Promise<RecurringBill> {
  const updated = await updateRecurringBill(id, { isActive });
  if (!updated) throw new RecurringBillsError("invalid_input", "Nothing to toggle");
  return updated;
}

/** Deletes a recurring bill. Throws not_found when the row does not exist (or is not owned). */
export async function deleteRecurringBill(id: string): Promise<void> {
  await call(async () => { await ok(await api.bills[":id"].$delete({ param: { id } })); });
}

// ---------- Payments ----------

export type BillPaymentInput =
  | { kind: "existing"; expenseId: string }
  | { kind: "new"; amount: number; paidOn: string; accountId?: string | null };

export async function recordBillPayment(id: string, dueDate: string, input: BillPaymentInput): Promise<Expense> {
  if (input.kind === "new" && (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 10_000_000 || Math.round(input.amount * 100) / 100 !== input.amount || !/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn))) throw new RecurringBillsError("invalid_input", "กรุณาตรวจสอบยอดและวันที่จ่ายจริง");
  const withAccount = input.kind === "new" && !!input.accountId;
  const json = input.kind === "new" ? { kind: "new" as const, dueDate, amount: input.amount, paidOn: input.paidOn, accountId: input.accountId ?? null } : { kind: "existing" as const, dueDate, expenseId: input.expenseId };
  return call(async () => (await (await ok(await api.bills[":id"].payments.$post({ param: { id }, json }))).json()) as Expense, (error) => {
    const accountReason = withAccount ? accountWriteError({ code: error.pgCode, message: error.message }) : null;
    if (accountReason) return accountReason;
    const text = error.message + (error.pgCode ?? "");
    return text.includes("already_paid") ? "บิลงวดนี้บันทึกว่าจ่ายแล้ว"
      : /expense_already_linked|expense_not_available|23505/.test(text) || error.status === 409 ? "รายจ่ายนี้ถูกใช้กับบิลแล้ว หรือไม่ใช่รายการยืนยันของคุณ"
      : text.includes("invalid_payment") ? "กรุณาตรวจสอบยอดและวันที่จ่ายจริง"
      : /card_bill_needs_transfer/.test(text) ? "ค่าบัตรเครดิตจ่ายด้วยเงินโอนเข้าบัตร กรุณาเลือกรายการโอนเข้าบัตรใบนี้ที่บันทึกไว้แล้ว"
      : /transfer_cannot_pay_bill/.test(text) ? "รายการโอนระหว่างบัญชีใช้จ่ายบิลทั่วไปไม่ได้ (ใช้ได้เฉพาะโอนเข้าบัตรกับบิลค่าบัตร)"
      : "บันทึกการจ่ายไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและ migration 032";
  });
}

/**
 * Confirmed expenses that could be the payment of this bill occurrence, newest first.
 * - An ordinary bill: transfer legs are left out (a transfer cannot pay it); expenses from the bill's account come first.
 * - A credit-card bill: only transfer legs into that card (paying a card is a transfer, not spending).
 */
export async function getBillPaymentCandidates(billId: string, dueDate: string, bill?: { accountId?: string | null; cardAccountId?: string | null }): Promise<Expense[]> {
  if (!/^[a-f0-9-]{36}$/i.test(billId)) throw new RecurringBillsError("invalid_input", "ไม่พบบิลนี้");
  const query = { dueDate, ...(bill?.accountId ? { accountId: bill.accountId } : {}), ...(bill?.cardAccountId ? { cardAccountId: bill.cardAccountId } : {}) };
  return call(async () => (await (await ok(await api.bills[":id"]["payment-candidates"].$get({ param: { id: billId }, query }))).json()) as Expense[]);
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

/** The bill's recorded payments, newest first (at most `limit`). */
export async function getBillPayments(billId: string, limit = 24): Promise<BillPayment[]> {
  return call(async () => (await (await ok(await api.bills[":id"].payments.$get({ param: { id: billId }, query: { limit: String(limit) } }))).json()) as BillPayment[]);
}
