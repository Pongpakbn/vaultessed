// createExpenseFromDiscord — the bot's ONLY expense write path.
//
// The command handler never touches the database: it collects the
// Discord interaction options and calls this service. Everything below
// (1) validates locally, (2) resolves the dashboard user from the
// profiles.discord_user_id account link — NEVER from user input — and
// (3) delegates the insert to the shared expenses-core, the exact same
// code path the web dashboard uses. No business logic is duplicated.
//
// source is always "discord_text"; status is always "confirmed" — the
// user typed the data themselves, so there is nothing to re-confirm.

import type { SupabaseClient } from "@supabase/supabase-js";

import { CATEGORIES } from "@shared/lib/constants";
import { describeError } from "@shared/lib/supabase/env";
import { insertExpenseRow, isExpensesError } from "@shared/lib/data/expenses-core";
import type { Expense, ExpenseInput } from "../types/finance";
import { isRealIsoDate, todayInBangkok } from "../lib/dates";

// ---------- Errors ----------

export type ExpenseServiceErrorKind =
  | "invalid_input"
  | "account_not_linked"
  | "database";

export class ExpenseServiceError extends Error {
  readonly kind: ExpenseServiceErrorKind;

  constructor(kind: ExpenseServiceErrorKind, message: string) {
    super(message);
    this.name = "ExpenseServiceError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to ExpenseServiceError. */
export function isExpenseServiceError(
  error: unknown
): error is ExpenseServiceError {
  return error instanceof ExpenseServiceError;
}

// ---------- Input ----------

/** Raw structured input collected from the /expense slash command. */
export type DiscordExpenseInput = {
  amount: number;
  category: string;
  merchant?: string | null;
  note?: string | null;
  /** YYYY-MM-DD; defaults to today in Asia/Bangkok. */
  date?: string | null;
};

/** Mirrors the Discord option limits — re-checked here so the rule
 *  holds no matter where the input came from. */
const MAX_MERCHANT_LENGTH = 100;
const MAX_NOTE_LENGTH = 200;

/** Sanity ceiling for a single Discord-typed expense (10M baht). */
const MAX_AMOUNT = 10_000_000;

function trimToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Validates Discord input and maps it to an ExpenseInput.
 * Throws ExpenseServiceError("invalid_input") with a Thai message that
 * is safe to show the user directly.
 */
export function toExpenseInputFromDiscord(
  input: DiscordExpenseInput,
  now: Date
): ExpenseInput {
  if (
    typeof input.amount !== "number" ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    throw new ExpenseServiceError(
      "invalid_input",
      "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
  }

  if (input.amount > MAX_AMOUNT) {
    throw new ExpenseServiceError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }

  const category = input.category?.trim() ?? "";
  if (!(CATEGORIES as readonly string[]).includes(category)) {
    throw new ExpenseServiceError(
      "invalid_input",
      `หมวดหมู่ไม่ถูกต้อง — ต้องเป็นหนึ่งใน: ${CATEGORIES.join(", ")}`
    );
  }

  const merchantName = trimToNull(input.merchant);
  if (merchantName && merchantName.length > MAX_MERCHANT_LENGTH) {
    throw new ExpenseServiceError(
      "invalid_input",
      `ชื่อร้านค้ายาวเกินไป (สูงสุด ${MAX_MERCHANT_LENGTH} ตัวอักษร)`
    );
  }

  const note = trimToNull(input.note);
  if (note && note.length > MAX_NOTE_LENGTH) {
    throw new ExpenseServiceError(
      "invalid_input",
      `โน้ตยาวเกินไป (สูงสุด ${MAX_NOTE_LENGTH} ตัวอักษร)`
    );
  }

  const expenseDate = input.date?.trim() || todayInBangkok(now);
  if (!isRealIsoDate(expenseDate)) {
    throw new ExpenseServiceError(
      "invalid_input",
      "รูปแบบวันที่ไม่ถูกต้อง — ต้องเป็น YYYY-MM-DD เช่น 2026-09-29"
    );
  }

  return {
    amount: input.amount,
    merchantName,
    expenseDate,
    category,
    paymentMethod: null, // not collected by /expense in this MVP
    source: "discord_text",
    status: "confirmed",
    note,
  };
}

// ---------- Account linking ----------

/** The dashboard account behind a Discord user. */
export type LinkedDiscordAccount = {
  userId: string;
  displayName: string;
};

/**
 * Looks up the dashboard account linked to a Discord user via
 * profiles.discord_user_id (unique index → at most one profile).
 * Returns null when the Discord user has not linked an account.
 *
 * The Discord user id comes from the interaction itself — a user can
 * never submit an id of their own through command options.
 */
export async function resolveLinkedDiscordAccount(
  supabase: SupabaseClient,
  discordUserId: string
): Promise<LinkedDiscordAccount | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("discord_user_id", discordUserId)
    .maybeSingle();
  if (error) {
    throw new ExpenseServiceError(
      "database",
      `profiles lookup failed: ${describeError(error)}`
    );
  }
  if (!data) return null;
  const row = data as { id: string; display_name: string | null };
  return {
    userId: row.id,
    displayName: row.display_name?.trim() || "ผู้ใช้",
  };
}

/**
 * Resolves the dashboard user id for a Discord user. Throws
 * "account_not_linked" when no profile is linked — nothing may be
 * written in that case.
 */
async function resolveUserIdFromDiscord(
  supabase: SupabaseClient,
  discordUserId: string
): Promise<string> {
  const account = await resolveLinkedDiscordAccount(supabase, discordUserId);
  if (!account) {
    throw new ExpenseServiceError(
      "account_not_linked",
      "กรุณาเชื่อมบัญชี Discord กับ Dashboard ก่อน"
    );
  }
  return account.userId;
}

// ---------- Public API ----------

/**
 * Validates Discord input, resolves the linked dashboard user, and
 * creates the expense through the shared expenses-core insert.
 * `options.now` is injectable for deterministic date-default tests.
 */
export async function createExpenseFromDiscord(
  supabase: SupabaseClient,
  discordUserId: string,
  input: DiscordExpenseInput,
  options: { now?: Date } = {}
): Promise<Expense> {
  if (!discordUserId?.trim()) {
    throw new ExpenseServiceError(
      "invalid_input",
      "discord user id is required (internal error)"
    );
  }

  // Validate locally first — cheap, and no DB roundtrip for bad input.
  const expenseInput = toExpenseInputFromDiscord(
    input,
    options.now ?? new Date()
  );

  // Ownership comes ONLY from the account link — never from input.
  const userId = await resolveUserIdFromDiscord(supabase, discordUserId);

  try {
    return await insertExpenseRow(supabase, userId, expenseInput);
  } catch (error) {
    if (isExpensesError(error)) {
      throw new ExpenseServiceError(
        error.kind === "invalid_input" ? "invalid_input" : "database",
        error.message
      );
    }
    throw error;
  }
}
