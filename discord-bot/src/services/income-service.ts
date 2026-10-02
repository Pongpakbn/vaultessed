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

import {
  insertIncomeRow,
  isIncomesError,
} from "@shared/lib/data/incomes-core";
import { toValidatedIncomeInput } from "@shared/lib/data/income-input-core";
import type { Income, IncomeInput } from "../types/finance";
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

/** Mirrors the Discord option limits — the rules themselves live in
 *  the shared income-input core (same code the LINE messages use). */
export function toIncomeInputFromDiscord(
  input: DiscordIncomeInput,
  now: Date
): IncomeInput & { source: string } {
  try {
    return toValidatedIncomeInput(input, now, "discord_text");
  } catch (error) {
    if (isIncomesError(error)) {
      throw new IncomeServiceError("invalid_input", error.message);
    }
    throw error;
  }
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
