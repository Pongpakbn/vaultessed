// Shared income domain core — the SINGLE source of truth for the
// income write path. Consumed by BOTH:
//   • the web app  (incomes.ts — signed-in user's browser client,
//     RLS re-checks ownership via auth.uid())
//   • the Discord bot (discord-bot/src/services/income-service.ts —
//     server-side service-role client, user_id resolved exclusively
//     from the profiles.discord_user_id account link)
//
// Portability rules for this module (the bot compiles it directly):
//   • NO Next.js imports, NO "@/..." aliases — relative imports only
//   • NO client construction — every function takes an injected
//     SupabaseClient; ownership is never caller-supplied
//
// `source` is the recording channel — the CALLER sets it ("web" or
// "discord_text"); it is never taken from a form or command option.
//
// The database speaks snake_case; the app keeps the camelCase domain
// types from ../../types/finance. Row mapping happens here, once.

import type { SupabaseClient } from "@supabase/supabase-js";

import { describeError } from "../supabase/env";
import { MAX_TRANSACTION_AMOUNT } from "../constants";
import type { Income, IncomeInput } from "../../types/finance";

// ---------- Errors ----------

export type IncomesErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "not_found"
  | "invalid_input"
  | "database";

export class IncomesError extends Error {
  readonly kind: IncomesErrorKind;

  constructor(kind: IncomesErrorKind, message: string) {
    super(message);
    this.name = "IncomesError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to IncomesError. */
export function isIncomesError(error: unknown): error is IncomesError {
  return error instanceof IncomesError;
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

/** Row shape of the `incomes` table. */
export type IncomeRow = {
  id: string;
  user_id: string;
  amount: number | string;
  income_date: string;
  income_type: string;
  source: string;
  note: string | null;
  created_at: string;
  updated_at: string;
  statement_origin?: Income["statementOrigin"];
  occurred_at?: string | null;
};

/** Insert payload (subset of columns). */
export type IncomePayload = {
  user_id?: string;
  amount?: number;
  income_date?: string;
  income_type?: string;
  source?: string;
  note?: string | null;
  occurred_at?: string | null;
};

export function mapRow(row: IncomeRow): Income {
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    incomeDate: row.income_date,
    incomeType: row.income_type,
    source: row.source,
    ...(row.statement_origin ? { statementOrigin: row.statement_origin } : {}),
    ...(row.occurred_at ? { occurredAt: row.occurred_at } : {}),
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Validation ----------

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
export function assertValidIncomeInput(fields: Partial<IncomeInput>): void {
  if (
    "amount" in fields &&
    (typeof fields.amount !== "number" ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0)
  ) {
    throw new IncomesError("invalid_input", "amount must be greater than 0");
  }
  if (
    "amount" in fields &&
    typeof fields.amount === "number" &&
    Number.isFinite(fields.amount) &&
    fields.amount > MAX_TRANSACTION_AMOUNT
  ) {
    throw new IncomesError(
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
    throw new IncomesError(
      "invalid_input",
      "ระบุจำนวนเงินได้ไม่เกิน 2 ตำแหน่งทศนิยม"
    );
  }
  if ("incomeDate" in fields && !fields.incomeDate) {
    throw new IncomesError("invalid_input", "incomeDate is required");
  }
  if ("incomeType" in fields && !fields.incomeType?.trim()) {
    throw new IncomesError("invalid_input", "incomeType is required");
  }
}

// ---------- Error translation ----------

/** Wraps a PostgREST error as a database (or not-found) IncomesError. */
export function toIncomesError(error: unknown): IncomesError {
  const message = (error as { message?: string } | null)?.message ?? "";
  if (/linked_transfer/.test(message)) return new IncomesError("invalid_input", "รายการนี้เชื่อมเป็นเงินโอนอยู่ กรุณายกเลิกการเชื่อมก่อนเปลี่ยนยอดหรือวันที่");
  if (/refund_exceeds_expense/.test(message)) return new IncomesError("invalid_input", "ยอดเงินคืนรวมต้องไม่เกินรายจ่ายเดิม และวันที่คืนต้องไม่ก่อนวันซื้อหรือเกินวันนี้");
  if (/invalid_occurrence_time/.test(message)) return new IncomesError("invalid_input", "เวลาเกิดรายการต้องตรงกับวันที่รายการในประเทศไทย");
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST116") {
    return new IncomesError(
      "not_found",
      "Income not found (or not owned by the current user)"
    );
  }
  return new IncomesError("database", describeError(error));
}

// ---------- Write path (client injected — never constructed here) ----------

/**
 * Inserts one income as `userId` through the injected client and
 * returns the stored row.
 *
 * This is the ONLY single-income insert in the codebase. The web passes the
 * signed-in user's client (user_id must equal auth.uid() — enforced
 * again by RLS); the bot passes its service-role client after
 * resolving the user from the Discord account link. Callers must
 * derive `userId` from a trusted identity, never from user input,
 * and must set `source` themselves.
 */
export async function insertIncomeRow(
  supabase: SupabaseClient,
  userId: string,
  input: IncomeInput & { source: string }
): Promise<Income> {
  assertValidIncomeInput(input);
  const { data, error } = await supabase
    .from("incomes")
    .insert({
      user_id: userId,
      amount: input.amount,
      income_date: input.incomeDate,
      income_type: input.incomeType,
      source: input.source,
      note: input.note,
      ...(input.occurredAt !== undefined ? { occurred_at: input.occurredAt } : {}),
    })
    .select("*")
    .single();
  if (error) throw toIncomesError(error);
  return mapRow(data as IncomeRow);
}
