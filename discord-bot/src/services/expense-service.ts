// createExpenseFromDiscord — the bot's ONLY expense write path.
//
// The command handler never touches the database: it collects the
// Discord interaction options and calls this service. Everything below
// (1) validates via the shared expense-input core (src/lib/
// expense-input-core.ts — the exact same rules the LINE text messages
// go through), (2) resolves the dashboard user from the
// profiles.discord_user_id account link — NEVER from user input — and
// (3) delegates the insert to the shared expenses-core, the exact same
// code path the web dashboard uses. No business logic is duplicated.
//
// source is always "discord_text"; status is always "confirmed" — the
// user typed the data themselves, so there is nothing to re-confirm.

import type { SupabaseClient } from "@supabase/supabase-js";

import { describeError } from "@shared/lib/supabase/env";
import {
  insertExpenseRow,
  isExpensesError,
} from "@shared/lib/data/expenses-core";
import { toValidatedExpenseInput } from "@shared/lib/data/expense-input-core";
import type { Expense, ExpenseInput } from "../types/finance";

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

/**
 * Validates Discord input and maps it to an ExpenseInput through the
 * shared core. Throws ExpenseServiceError("invalid_input") with a
 * Thai message that is safe to show the user directly.
 */
export function toExpenseInputFromDiscord(
  input: DiscordExpenseInput,
  now: Date
): ExpenseInput {
  try {
    return toValidatedExpenseInput(input, now, "discord_text");
  } catch (error) {
    if (isExpensesError(error)) {
      throw new ExpenseServiceError("invalid_input", error.message);
    }
    throw error;
  }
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
