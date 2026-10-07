// LINE account-link data layer.
//
// profiles.line_user_id is server-managed (012): the web session can
// never write it directly. Linking works by pairing code — the signed-
// in user asks the server for a short-lived 6-digit code (issued on the
// service-role connection; 016 gives the web session no access to
// line_link_codes, so nobody can pick their own code or expiry), then
// sends "/link <code>" from LINE; the webhook consumes the code on the
// same service-role connection. Possession of a live code is the proof
// of ownership, so no identity can be claimed from outside.

import type { SupabaseClient } from "@supabase/supabase-js";

import { describeError } from "@/lib/supabase/env";

/** Codes live 10 minutes; the UI regenerates on demand. */
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_LENGTH = 6;
/** A 6-digit code is guessable, so each LINE user gets this many wrong
 *  tries per window before /link stops checking codes at all. */
const MAX_FAILED_LINK_ATTEMPTS = 5;
const LINK_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export type LineLinkStatus = {
  linked: boolean;
  lineUserId: string | null;
};

export type LineLinkErrorKind =
  | "not_authenticated"
  | "not_configured"
  | "database";

export class LineLinkError extends Error {
  readonly kind: LineLinkErrorKind;

  constructor(kind: LineLinkErrorKind, message: string) {
    super(message);
    this.name = "LineLinkError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to LineLinkError. */
export function isLineLinkError(error: unknown): error is LineLinkError {
  return error instanceof LineLinkError;
}

/** Reads the signed-in user's LINE link state from their own profile. */
export async function getLineConnectionStatus(
  supabase: SupabaseClient,
  userId: string
): Promise<LineLinkStatus> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, line_user_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    throw new LineLinkError("database", describeError(error));
  }
  const lineUserId = (data as { line_user_id?: string | null } | null)
    ?.line_user_id ?? null;
  return { linked: lineUserId !== null, lineUserId };
}

function randomCode(): string {
  const digits = "0123456789";
  let code = "";
  const bytes = new Uint32Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += digits[bytes[i] % digits.length];
  }
  return code;
}

/**
 * Issues (or replaces) a user's pairing code. `supabase` must be the
 * service-role client and `userId` the session-verified user. Returns
 * the code and its expiry for display.
 */
export async function createLineLinkCode(
  supabase: SupabaseClient,
  userId: string
): Promise<{ code: string; expiresAt: Date }> {
  const code = randomCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  const { error } = await supabase
    .from("line_link_codes")
    .upsert(
      { user_id: userId, code, expires_at: expiresAt.toISOString() },
      { onConflict: "user_id" }
    );
  if (error) {
    throw new LineLinkError("database", describeError(error));
  }
  return { code, expiresAt };
}

/**
 * Removes the LINE link from a user's profile. `supabase` must be the
 * service-role client (identity columns are server-managed, 012) and
 * `userId` the session-verified user.
 */
export async function unlinkLineAccount(
  supabase: SupabaseClient,
  userId: string
): Promise<LineLinkStatus> {
  const { error } = await supabase
    .from("profiles")
    .update({ line_user_id: null })
    .eq("id", userId);
  if (error) {
    throw new LineLinkError("database", describeError(error));
  }
  return { linked: false, lineUserId: null };
}

// ---------- Webhook side (service-role client) ----------

export type ConsumeLineLinkResult =
  | { kind: "linked" }
  | { kind: "invalid_code" }
  | { kind: "already_linked" }
  | { kind: "line_taken" }
  | { kind: "rate_limited" }
  | { kind: "database" };

/**
 * Consumes a pairing code from the LINE side: resolves the dashboard
 * account behind the code and writes the LINE user id onto that
 * profile (service role — identity columns are server-managed). One
 * LINE account maps to at most one dashboard account (unique index on
 * profiles.line_user_id, migration 009).
 */
export async function consumeLineLinkCode(
  supabase: SupabaseClient,
  lineUserId: string,
  code: string
): Promise<ConsumeLineLinkResult> {
  const { data: attempt, error: attemptError } = await supabase
    .from("line_link_attempts")
    .select("failed_count, window_started_at")
    .eq("line_user_id", lineUserId)
    .maybeSingle();
  if (attemptError) return { kind: "database" };
  const now = Date.now();
  const window = attempt as
    | { failed_count: number; window_started_at: string }
    | null;
  const windowOpen =
    window !== null &&
    now - new Date(window.window_started_at).getTime() < LINK_ATTEMPT_WINDOW_MS;
  const failedSoFar = windowOpen ? window.failed_count : 0;
  if (failedSoFar >= MAX_FAILED_LINK_ATTEMPTS) return { kind: "rate_limited" };

  const rejectCode = async (): Promise<ConsumeLineLinkResult> => {
    const { error } = await supabase.from("line_link_attempts").upsert(
      {
        line_user_id: lineUserId,
        failed_count: failedSoFar + 1,
        window_started_at: windowOpen
          ? window.window_started_at
          : new Date(now).toISOString(),
      },
      { onConflict: "line_user_id" }
    );
    return error ? { kind: "database" } : { kind: "invalid_code" };
  };

  const { data: codeRow, error: codeError } = await supabase
    .from("line_link_codes")
    .select("user_id, code, expires_at")
    .eq("code", code)
    .maybeSingle();

  if (codeError) return { kind: "database" };
  if (!codeRow) return rejectCode();
  const expiresAt = new Date(
    (codeRow as { expires_at: string }).expires_at
  ).getTime();
  if (Number.isNaN(expiresAt) || expiresAt < now) return rejectCode();
  const targetUserId = (codeRow as { user_id: string }).user_id;

  // Who owns this LINE id today?
  const { data: holder, error: holderError } = await supabase
    .from("profiles")
    .select("id")
    .eq("line_user_id", lineUserId)
    .maybeSingle();
  if (holderError) return { kind: "database" };
  if (holder) {
    return (holder as { id: string }).id === targetUserId
      ? { kind: "already_linked" }
      : { kind: "line_taken" };
  }

  // Link. A 23505 here means a concurrent writer took the LINE id
  // first — the same answer as the pre-check above.
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ line_user_id: lineUserId })
    .eq("id", targetUserId);
  if (updateError) {
    if ((updateError as { code?: string }).code === "23505") {
      return { kind: "line_taken" };
    }
    return { kind: "database" };
  }

  // Burn the code so it cannot link a second account.
  await supabase.from("line_link_codes").delete().eq("user_id", targetUserId);
  await supabase.from("line_link_attempts").delete().eq("line_user_id", lineUserId);
  return { kind: "linked" };
}
