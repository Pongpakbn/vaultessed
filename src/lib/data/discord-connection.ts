// Discord account-link data layer — the ONLY module that writes
// profiles.discord_user_id from the web side.
//
// The WRITE functions must be called with the service-role client:
// 012_protect_identity_links.sql revokes UPDATE/INSERT on
// discord_user_id/line_user_id from the authenticated role (any
// signed-in user could otherwise claim someone else's chat identity
// over PostgREST), so RLS alone is deliberately not enough here.
// Ownership still holds because callers pass the user id from the
// SERVER session (auth.getUser), never from the request, and every
// write filters .eq("id", userId).
//
// Duplicate protection is the partial unique index
// profiles_discord_user_id_key: linking a Discord id already owned by
// another profile fails with Postgres 23505, translated here to the
// "already_linked_to_other" error — one Discord account maps to at
// most one dashboard account in every race.
//
// The Discord bot reads the same column through its own service-role
// lookup (discord-bot/src/services/expense-service.ts); this module
// is web-only and never compiled by the bot.

import type { SupabaseClient } from "@supabase/supabase-js";

import { describeError } from "@/lib/supabase/env";

// ---------- Errors ----------

export type DiscordConnectionErrorKind =
  | "invalid_input"
  | "already_linked_to_other"
  | "not_found"
  | "database";

export class DiscordConnectionError extends Error {
  readonly kind: DiscordConnectionErrorKind;

  constructor(kind: DiscordConnectionErrorKind, message: string) {
    super(message);
    this.name = "DiscordConnectionError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to DiscordConnectionError. */
export function isDiscordConnectionError(
  error: unknown
): error is DiscordConnectionError {
  return error instanceof DiscordConnectionError;
}

// ---------- Types ----------

/** Connection state shown on the integrations page. */
export type DiscordConnectionStatus = {
  connected: boolean;
  discordUserId: string | null;
};

type ProfileLinkRow = {
  id: string;
  discord_user_id: string | null;
};

function statusFromRow(row: ProfileLinkRow | null): DiscordConnectionStatus {
  const discordUserId = row?.discord_user_id ?? null;
  return { connected: discordUserId !== null, discordUserId };
}

// ---------- Validation & error translation ----------

/**
 * Discord user ids are numeric snowflakes. This is a sanity check on a
 * value the server obtained from Discord's own /users/@me — never from
 * user input.
 */
const DISCORD_USER_ID_RE = /^\d{1,25}$/;

/** Translates a PostgREST error into the link-domain taxonomy. */
function toDiscordConnectionError(error: unknown): DiscordConnectionError {
  const code = (error as { code?: string } | null)?.code;
  const message = describeError(error);

  if (code === "23505" && message.includes("profiles_discord_user_id_key")) {
    return new DiscordConnectionError(
      "already_linked_to_other",
      "Discord นี้ถูกเชื่อมต่อกับบัญชีอื่นอยู่"
    );
  }
  if (code === "PGRST116") {
    return new DiscordConnectionError(
      "not_found",
      "ไม่พบโปรไฟล์ของบัญชีนี้"
    );
  }
  return new DiscordConnectionError("database", message);
}

// ---------- Public API (client injected — never constructed here) ----------

/**
 * Reads the signed-in user's Discord connection state. Callers derive
 * `userId` from the authenticated session — never from user input.
 */
export async function getDiscordConnectionStatus(
  supabase: SupabaseClient,
  userId: string
): Promise<DiscordConnectionStatus> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, discord_user_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw toDiscordConnectionError(error);
  return statusFromRow(data as ProfileLinkRow | null);
}

/**
 * Links a Discord user id to the signed-in user's own profile.
 * Overwrites the user's OWN previous link (allowed) but can never
 * take an id owned by another profile — the unique index rejects it
 * with 23505, surfaced as "already_linked_to_other".
 */
export async function linkDiscordAccount(
  supabase: SupabaseClient,
  userId: string,
  discordUserId: string
): Promise<DiscordConnectionStatus> {
  const trimmed = discordUserId?.trim() ?? "";
  if (!DISCORD_USER_ID_RE.test(trimmed)) {
    throw new DiscordConnectionError(
      "invalid_input",
      "Discord User ID ไม่ถูกต้อง"
    );
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ discord_user_id: trimmed })
    .eq("id", userId) // own row only — ownership filter, never unfiltered
    .select("id, discord_user_id")
    .single();
  if (error) throw toDiscordConnectionError(error);
  return statusFromRow(data as ProfileLinkRow);
}

/**
 * Removes the Discord link from the signed-in user's own profile.
 * The freed Discord id can then be linked to a different account.
 */
export async function unlinkDiscordAccount(
  supabase: SupabaseClient,
  userId: string
): Promise<DiscordConnectionStatus> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ discord_user_id: null })
    .eq("id", userId) // own row only
    .select("id, discord_user_id")
    .single();
  if (error) throw toDiscordConnectionError(error);
  return statusFromRow(data as ProfileLinkRow);
}
