// createIncomeFromDiscord — the bot's ONLY income write path.
//
// Mirrors expense-service exactly: the command handler never touches
// the database. Everything below (1) validates locally with the
// Discord input limits, (2) resolves the dashboard user from the
// profiles.discord_user_id account link — NEVER from user input, and
// (3) delegates the insert to the shared incomes-core, the exact same
// code path the web dashboard uses. No business logic is duplicated.
//
// source is always "discord_text" — the user typed the data
// themselves. The incomes table has no status column, so there is
// nothing to confirm.

import type { SupabaseClient } from "@supabase/supabase-js";

import { INCOME_TYPES } from "@shared/lib/constants";
import {
  insertIncomeRow,
  isIncomesError,
} from "@shared/lib/data/incomes-core";
import type { Income, IncomeInput } from "../types/finance";
import { isRealIsoDate, todayInBangkok } from "../lib/dates";
import {
  isExpenseServiceError,
  resolveLinkedDiscordAccount,
} from "./expense-service";

// ---------- Errors ----------

export type IncomeServiceErrorKind =
  | "invalid_input"
  | "account_not_linked"
  | "database";

export class IncomeServiceError extends Error {
  readonly kind: IncomeServiceErrorKind;

  constructor(kind: IncomeServiceErrorKind, message: string) {
    super(message);
    this.name = "IncomeServiceError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to IncomeServiceError. */
export function isIncomeServiceError(
  error: unknown
): error is IncomeServiceError {
  return error instanceof IncomeServiceError;
}

// ---------- Input ----------

/** Raw structured input collected from the /income slash command. */
export type DiscordIncomeInput = {
  amount: number;
  incomeType: string;
  note?: string | null;
  /** YYYY-MM-DD; defaults to today in Asia/Bangkok. */
  date?: string | null;
};

/** Mirrors the Discord option limits — re-checked here so the rule
 *  holds no matter where the input came from. */
const MAX_AMOUNT = 10_000_000;
const MAX_TYPE_LENGTH = 50;
const MAX_NOTE_LENGTH = 200;

function trimToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Validates Discord input and maps it to an IncomeInput with
 * source="discord_text". Throws IncomeServiceError("invalid_input")
 * with a Thai message safe to show the user directly.
 */
export function toIncomeInputFromDiscord(
  input: DiscordIncomeInput,
  now: Date
): IncomeInput & { source: string } {
  if (
    typeof input.amount !== "number" ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    throw new IncomeServiceError(
      "invalid_input",
      "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
  }

  if (input.amount > MAX_AMOUNT) {
    throw new IncomeServiceError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }

  const incomeType = input.incomeType?.trim() ?? "";
  if (!incomeType) {
    throw new IncomeServiceError("invalid_input", "ประเภทรายรับต้องไม่ว่าง");
  }
  if (!(INCOME_TYPES as readonly string[]).includes(incomeType)) {
    throw new IncomeServiceError(
      "invalid_input",
      `ประเภทรายรับไม่ถูกต้อง — ต้องเป็นหนึ่งใน: ${INCOME_TYPES.join(", ")}`
    );
  }
  if (incomeType.length > MAX_TYPE_LENGTH) {
    throw new IncomeServiceError(
      "invalid_input",
      `ประเภทรายรับยาวเกินไป (สูงสุด ${MAX_TYPE_LENGTH} ตัวอักษร)`
    );
  }

  const note = trimToNull(input.note);
  if (note && note.length > MAX_NOTE_LENGTH) {
    throw new IncomeServiceError(
      "invalid_input",
      `โน้ตยาวเกินไป (สูงสุด ${MAX_NOTE_LENGTH} ตัวอักษร)`
    );
  }

  const incomeDate = input.date?.trim() || todayInBangkok(now);
  if (!isRealIsoDate(incomeDate)) {
    throw new IncomeServiceError(
      "invalid_input",
      "รูปแบบวันที่ไม่ถูกต้อง — ต้องเป็น YYYY-MM-DD เช่น 2026-10-01"
    );
  }

  return {
    amount: input.amount,
    incomeDate,
    incomeType,
    note,
    source: "discord_text",
  };
}

// ---------- Public API ----------

/**
 * Validates Discord input, resolves the linked dashboard user, and
 * creates the income through the shared incomes-core insert.
 * `options.now` is injectable for deterministic date-default tests.
 */
export async function createIncomeFromDiscord(
  supabase: SupabaseClient,
  discordUserId: string,
  input: DiscordIncomeInput,
  options: { now?: Date } = {}
): Promise<Income> {
  if (!discordUserId?.trim()) {
    throw new IncomeServiceError(
      "invalid_input",
      "discord user id is required (internal error)"
    );
  }

  // Validate locally first — cheap, and no DB roundtrip for bad input.
  const incomeInput = toIncomeInputFromDiscord(
    input,
    options.now ?? new Date()
  );

  // Ownership comes ONLY from the account link — never from input.
  // The lookup throws ExpenseServiceError — translate so callers of
  // this module only ever see IncomeServiceError.
  const account = await resolveLinkedDiscordAccount(
    supabase,
    discordUserId
  ).catch((error: unknown) => {
    if (isExpenseServiceError(error)) {
      throw new IncomeServiceError(
        error.kind === "invalid_input" ? "invalid_input" : "database",
        error.message
      );
    }
    throw error;
  });
  if (!account) {
    throw new IncomeServiceError(
      "account_not_linked",
      "กรุณาเชื่อมบัญชี Discord กับ Dashboard ก่อน"
    );
  }

  try {
    return await insertIncomeRow(supabase, account.userId, incomeInput);
  } catch (error) {
    if (isIncomesError(error)) {
      throw new IncomeServiceError(
        error.kind === "invalid_input" ? "invalid_input" : "database",
        error.message
      );
    }
    throw error;
  }
}
