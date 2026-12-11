// Financial-settings data-access layer — the ONLY module allowed to
// query the financial_settings table. One row per user (user_id
// UNIQUE); upsert writes the signed-in user's own row only.
//
// Error taxonomy mirrors the other data layers.

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAuthContext } from "@/lib/data/auth-context";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import { MAX_SETTINGS_AMOUNT } from "@/lib/constants";
import type { BalanceSource, FinancialSettings } from "@/types/finance";

// ---------- Errors ----------

export type FinancialSettingsErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "invalid_input"
  | "database";

export class FinancialSettingsError extends Error {
  readonly kind: FinancialSettingsErrorKind;

  constructor(kind: FinancialSettingsErrorKind, message: string) {
    super(message);
    this.name = "FinancialSettingsError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to FinancialSettingsError. */
export function isFinancialSettingsError(
  error: unknown
): error is FinancialSettingsError {
  return error instanceof FinancialSettingsError;
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

type FinancialSettingsRow = {
  id: string;
  user_id: string;
  current_balance: number | string;
  balance_as_of: string;
  safety_buffer: number | string;
  planned_savings: number | string;
  income_day: number | null;
  next_income_date: string | null;
  next_income_amount: number | string | null;
  balance_source?: "manual" | "accounts" | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: FinancialSettingsRow): FinancialSettings {
  return {
    id: row.id,
    userId: row.user_id,
    currentBalance: Number(row.current_balance),
    balanceAsOf: row.balance_as_of,
    safetyBuffer: Number(row.safety_buffer),
    plannedSavings: Number(row.planned_savings ?? 0),
    incomeDay: row.income_day ?? null,
    nextIncomeDate: row.next_income_date,
    nextIncomeAmount:
      row.next_income_amount == null ? null : Number(row.next_income_amount),
    balanceSource: row.balance_source === "accounts" ? "accounts" : "manual",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Validation ----------

export type FinancialSettingsInput = {
  currentBalance: number;
  /** Time the user checked the balance; defaults to the instant of saving. */
  balanceAsOf?: string;
  safetyBuffer: number;
  plannedSavings: number;
  /** Monthly payday (1–31); when set, nextIncomeDate is not stored. */
  incomeDay?: number | null;
  nextIncomeDate?: string | null;
  nextIncomeAmount?: number | null;
};

function checkedBalanceTime(value?: string): string {
  if (value === undefined) return new Date().toISOString();
  const time = Date.parse(value);
  const day = value.slice(0, 10);
  const calendarTime = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(time) || !Number.isFinite(calendarTime) || new Date(calendarTime).toISOString().slice(0, 10) !== day || time > Date.now()) {
    throw new FinancialSettingsError("invalid_input", "เวลาที่ตรวจยอดต้องเป็นวันและเวลาที่ถูกต้อง และไม่อยู่ในอนาคต");
  }
  return new Date(time).toISOString();
}

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(input: FinancialSettingsInput): void {
  if (
    typeof input.currentBalance !== "number" ||
    !Number.isFinite(input.currentBalance)
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "ยอดเงินปัจจุบันต้องเป็นตัวเลข"
    );
  }
  if (Math.abs(input.currentBalance) > MAX_SETTINGS_AMOUNT) {
    // numeric(12,2) caps at 9,999,999,999.99 — over that, Postgres
    // rejects the row and the failure used to masquerade as a
    // connection error.
    throw new FinancialSettingsError(
      "invalid_input",
      "ยอดเงินปัจจุบันต้องน้อยกว่า 1,000,000,000 บาท"
    );
  }
  if (
    typeof input.safetyBuffer !== "number" ||
    !Number.isFinite(input.safetyBuffer) ||
    input.safetyBuffer < 0
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "เงินสำรองขั้นต่ำต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป"
    );
  }
  if (input.safetyBuffer > MAX_SETTINGS_AMOUNT) {
    throw new FinancialSettingsError(
      "invalid_input",
      "เงินสำรองขั้นต่ำต้องน้อยกว่า 1,000,000,000 บาท"
    );
  }
  if (
    typeof input.plannedSavings !== "number" ||
    !Number.isFinite(input.plannedSavings) ||
    input.plannedSavings < 0
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "เงินออมตามแผนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป"
    );
  }
  if (input.plannedSavings > MAX_SETTINGS_AMOUNT) {
    throw new FinancialSettingsError(
      "invalid_input",
      "เงินออมตามแผนต้องน้อยกว่า 1,000,000,000 บาท"
    );
  }
  if (
    input.incomeDay != null &&
    (!Number.isInteger(input.incomeDay) || input.incomeDay < 1 || input.incomeDay > 31)
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "วันที่รับเงินทุกเดือนต้องอยู่ระหว่าง 1–31"
    );
  }
  const { nextIncomeDate, nextIncomeAmount } = input;
  if (
    nextIncomeAmount != null &&
    (typeof nextIncomeAmount !== "number" ||
      !Number.isFinite(nextIncomeAmount) ||
      nextIncomeAmount <= 0)
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "จำนวนรายรับครั้งถัดไปต้องมากกว่า 0 (หรือเว้นว่างไว้)"
    );
  }
  if (nextIncomeAmount != null && nextIncomeAmount > MAX_SETTINGS_AMOUNT) {
    throw new FinancialSettingsError(
      "invalid_input",
      "จำนวนรายรับครั้งถัดไปต้องน้อยกว่า 1,000,000,000 บาท"
    );
  }
  if (nextIncomeDate != null && !/^\d{4}-\d{2}-\d{2}$/.test(nextIncomeDate)) {
    throw new FinancialSettingsError(
      "invalid_input",
      "รูปแบบวันที่รายรับถัดไปไม่ถูกต้อง (YYYY-MM-DD)"
    );
  }
}

// ---------- Context guard ----------

async function requireAuthContext(): Promise<{
  supabase: SupabaseClient;
  userId: string;
}> {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new FinancialSettingsError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Financial settings require a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

function toError(error: unknown): FinancialSettingsError {
  return new FinancialSettingsError("database", describeError(error));
}

// ---------- Public API ----------

/**
 * Creates or updates the signed-in user's single settings row
 * (upsert scoped to their own user_id — never anyone else's). Saving
 * restates the balance at the supplied checked time (now by default).
 * Transactions are compared by occurrence time rather than recording time.
 */
export async function upsertFinancialSettings(
  input: FinancialSettingsInput
): Promise<FinancialSettings> {
  assertValid(input);
  const balanceAsOf = checkedBalanceTime(input.balanceAsOf);
  const { supabase, userId } = await requireAuthContext();

  const { data, error } = await supabase
    .from("financial_settings")
    .upsert(
      {
        user_id: userId,
        current_balance: input.currentBalance,
        balance_as_of: balanceAsOf,
        safety_buffer: input.safetyBuffer,
        planned_savings: input.plannedSavings,
        income_day: input.incomeDay ?? null,
        next_income_date: input.incomeDay != null ? null : (input.nextIncomeDate ?? null),
        next_income_amount: input.nextIncomeAmount ?? null,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();
  if (error) throw toError(error);
  return mapRow(data as FinancialSettingsRow);
}

/** Saving preferences must never silently restate the user's balance. */
export async function updateFinancialPreferences(input: Omit<FinancialSettingsInput, "currentBalance" | "balanceAsOf">): Promise<FinancialSettings> {
  assertValid({ ...input, currentBalance: 0 });
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase.from("financial_settings").update({
    safety_buffer: input.safetyBuffer, planned_savings: input.plannedSavings,
    income_day: input.incomeDay ?? null,
    next_income_date: input.incomeDay != null ? null : input.nextIncomeDate ?? null,
    next_income_amount: input.nextIncomeAmount ?? null,
  }).eq("user_id", userId).select("*").single();
  if (error) throw toError(error);
  return mapRow(data as FinancialSettingsRow);
}

/** Explicit balance reconciliation; leaves all preferences untouched. */
export async function updateActualBalance(currentBalance: number, balanceAsOf?: string): Promise<FinancialSettings> {
  assertValid({ currentBalance, safetyBuffer: 0, plannedSavings: 0 });
  const checkedAt = checkedBalanceTime(balanceAsOf);
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase.from("financial_settings").update({
    current_balance: currentBalance, balance_as_of: checkedAt,
  }).eq("user_id", userId).select("*").single();
  if (error) throw toError(error);
  return mapRow(data as FinancialSettingsRow);
}

/** Chooses where Safe-to-Spend takes the balance from. The typed balance is kept, so switching back is lossless. Needs migration 045. */
export async function updateBalanceSource(source: BalanceSource): Promise<FinancialSettings> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase.from("financial_settings").update({ balance_source: source }).eq("user_id", userId).select("*").single();
  if (error) {
    const missing = error.code === "42703" || error.code === "PGRST204" || /balance_source/.test(error.message ?? "");
    throw new FinancialSettingsError(missing ? "database" : "database", missing ? "ยังเปลี่ยนแหล่งยอดเงินไม่ได้ ต้องติดตั้ง migration 045 ก่อน" : describeError(error));
  }
  return mapRow(data as FinancialSettingsRow);
}

/** Where Safe-to-Spend takes its balance from. Manual when there is no row or migration 045 has not run. */
export async function getBalanceSource(): Promise<BalanceSource> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase.from("financial_settings").select("balance_source").eq("user_id", userId).maybeSingle();
  if (error || !data) return "manual";
  return (data as { balance_source?: string | null }).balance_source === "accounts" ? "accounts" : "manual";
}
