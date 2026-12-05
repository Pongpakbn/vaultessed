// Shared browser-side auth resolver for every data module.
//
// Each per-table layer used to carry its own copy of this guard, each
// calling auth.getUser() — a NETWORK round-trip on every page load and
// every mutation (the dashboard loader alone paid it five times).
// The token cache holds the signed-in user in memory (one fetch of
// /auth/token per token lifetime) and costs nothing on the wire. Authorization is unchanged: every query still goes through
// RLS, so a stale session can only fail — never read another user's
// rows.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthUser } from "@pongpakbn/auth";

import { getSupabaseBrowserClient, getTokenCache } from "@/lib/supabase/client";

export type ResolvedAuthContext =
  | { ok: true; supabase: SupabaseClient; user: AuthUser }
  | { ok: false; reason: "not_configured" | "not_authenticated" };

/**
 * Resolves the (browser client, signed-in user) pair every data
 * module needs, or says why it can't. Callers map the reason onto
 * their own typed error (ExpensesError, BudgetsError, …) so the
 * public error shapes stay unchanged.
 */
export async function resolveAuthContext(): Promise<ResolvedAuthContext> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return { ok: false, reason: "not_configured" };
  }

  const user = await getTokenCache().getUser();
  if (!user) {
    return { ok: false, reason: "not_authenticated" };
  }

  return { ok: true, supabase, user };
}
