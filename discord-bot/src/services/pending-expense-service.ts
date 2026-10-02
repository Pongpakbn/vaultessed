// Pending-expense transitions for the Discord review buttons — the
// DISCORD adapter over the shared pending-expense core
// (src/lib/data/pending-expense-core.ts). The LINE webhook calls the
// same core with identities resolved from profiles.line_user_id.
//
// Every function follows the same security chain:
//   1. cheap uuid shape check — anything else is an immediate
//      "not_found" before any database roundtrip,
//   2. resolve the dashboard user from the INTERACTION's Discord user
//      id (never client-supplied) via profiles.discord_user_id,
//   3. hand (expenseId, userId) to the core, which loads/updates
//      filtered by BOTH and re-checks status='pending' in every
//      UPDATE's WHERE clause so double-clicks and races are no-ops.
//
// Cancel NEVER deletes — the row is kept with status "cancelled".
// Edits keep status "pending" (confirming is a separate, explicit
// action). All writes go through the service-role client, which lives
// only in this server-side process.

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  cancelPendingExpense as cancelForUser,
  confirmPendingExpense as confirmForUser,
  getPendingExpense as getForUser,
  looksLikeExpenseId,
  PendingExpenseError,
  updatePendingExpense as updateForUser,
} from "@shared/lib/data/pending-expense-core";
import type { PendingExpenseEditInput } from "@shared/lib/data/pending-expense-core";
import type { Expense } from "../types/finance";
import { isExpenseServiceError, resolveLinkedDiscordAccount } from "./expense-service";

export {
  isPendingExpenseError,
  PendingExpenseError,
  toEditPayload,
} from "@shared/lib/data/pending-expense-core";
export type {
  PendingExpenseEditInput,
  PendingExpenseErrorKind,
} from "@shared/lib/data/pending-expense-core";

// ---------- Discord identity → dashboard user ----------

/**
 * Resolves the dashboard user id for a Discord user. Throws
 * "not_linked" when no profile is linked — nothing may be written in
 * that case.
 */
async function requireUserIdFromDiscord(
  supabase: SupabaseClient,
  discordUserId: string
): Promise<string> {
  const account = await resolveLinkedDiscordAccount(
    supabase,
    discordUserId
  ).catch((error: unknown) => {
    if (isExpenseServiceError(error)) {
      throw new PendingExpenseError("database", error.message);
    }
    throw error;
  });
  if (!account) {
    throw new PendingExpenseError(
      "not_linked",
      "กรุณาเชื่อมบัญชี Discord กับ Dashboard ก่อน"
    );
  }
  return account.userId;
}

/** uuid shape guard + identity resolution, in the core's required order. */
async function resolveForDiscord(
  supabase: SupabaseClient,
  expenseId: string,
  discordUserId: string
): Promise<string> {
  if (!looksLikeExpenseId(expenseId)) {
    throw new PendingExpenseError("not_found", "ไม่พบรายการนี้");
  }
  return requireUserIdFromDiscord(supabase, discordUserId);
}

// ---------- Public API (unchanged shapes) ----------

/** The owner's pending expense — or a typed error explaining why not. */
export async function getPendingExpenseForDiscordUser(
  supabase: SupabaseClient,
  expenseId: string,
  discordUserId: string
): Promise<Expense> {
  const userId = await resolveForDiscord(supabase, expenseId, discordUserId);
  return getForUser(supabase, expenseId, userId);
}

/** Confirms the owner's pending expense (pending → confirmed). */
export async function confirmPendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  discordUserId: string
): Promise<Expense> {
  const userId = await resolveForDiscord(supabase, expenseId, discordUserId);
  return confirmForUser(supabase, expenseId, userId);
}

/**
 * Cancels the owner's pending expense (pending → cancelled).
 * The row is NEVER deleted — history is kept.
 */
export async function cancelPendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  discordUserId: string
): Promise<Expense> {
  const userId = await resolveForDiscord(supabase, expenseId, discordUserId);
  return cancelForUser(supabase, expenseId, userId);
}

/**
 * Updates the owner's pending expense. status stays "pending"
 * (confirming is a separate explicit action) and the UPDATE re-checks
 * ownership + pending in its WHERE clause.
 */
export async function updatePendingExpense(
  supabase: SupabaseClient,
  expenseId: string,
  discordUserId: string,
  input: PendingExpenseEditInput
): Promise<Expense> {
  const userId = await resolveForDiscord(supabase, expenseId, discordUserId);
  return updateForUser(supabase, expenseId, userId, input);
}
