// Profile data-access layer — the ONLY module that queries the
// profiles table. Rows are strictly the signed-in user's own: the RLS
// policies (003_profiles_for_auth.sql) enforce auth.uid() = id and
// every write filters by the authenticated user's id as well.
//
// Error taxonomy mirrors @/lib/data/expenses.

import type { SupabaseClient, User } from "@supabase/supabase-js";

import { resolveAuthContext } from "@/lib/data/auth-context";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";
import type { Profile } from "@/types/finance";

// ---------- Errors ----------

export type ProfileErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "database";

export class ProfileError extends Error {
  readonly kind: ProfileErrorKind;

  constructor(kind: ProfileErrorKind, message: string) {
    super(message);
    this.name = "ProfileError";
    this.kind = kind;
  }
}

// ---------- Row mapping ----------

type ProfileRow = {
  id: string;
  display_name: string;
  username: string;
  discord_user_id: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: ProfileRow): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    username: row.username,
  };
}

/**
 * The profile a user would get from their own account data: the
 * display_name sent at signup, else the email handle, else the generic
 * Thai default. Seeds a missing row, and stands in on screen while the
 * row cannot be read.
 */
export function fallbackProfile(
  user: Pick<User, "id" | "email" | "user_metadata">
): Profile {
  const metadataName = user.user_metadata?.display_name;
  return {
    id: user.id,
    displayName:
      (typeof metadataName === "string" && metadataName.trim()) ||
      user.email?.split("@")[0] ||
      "ผู้ใช้",
    username: null,
  };
}

// ---------- Context guard ----------

async function requireAuthContext(): Promise<{
  supabase: SupabaseClient;
  user: User;
}> {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new ProfileError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "Profile access requires a signed-in user (auth session missing)"
    );
  }
  return { supabase: ctx.supabase, user: ctx.user };
}

// ---------- Public API ----------

/** The signed-in user's profile, or null when the row does not exist. */
export async function getProfile(): Promise<Profile | null> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .maybeSingle();
  if (error) throw new ProfileError("database", describeError(error));
  return data ? mapRow(data as ProfileRow) : null;
}

/**
 * Returns the signed-in user's profile, creating it when missing.
 *
 * Normally the on_auth_user_created trigger already inserted the row at
 * signup; this covers signups that happened before the trigger existed
 * (e.g. migrations applied after the account was created). Never
 * overwrites an existing row.
 */
export async function ensureProfile(): Promise<Profile> {
  const { supabase, user } = await requireAuthContext();

  const existing = await getProfile();
  if (existing) return existing;

  const fallbackName = fallbackProfile(user).displayName;

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      { id: user.id, display_name: fallbackName },
      { onConflict: "id", ignoreDuplicates: true }
    )
    .select("*")
    .maybeSingle();
  if (error) throw new ProfileError("database", describeError(error));

  // Another writer (the trigger) may have won the race — read it back.
  if (data) return mapRow(data as ProfileRow);
  const reread = await getProfile();
  if (!reread) {
    throw new ProfileError(
      "database",
      "Profile row is missing and could not be created"
    );
  }
  return reread;
}

/**
 * Updates the signed-in user's own profile (filtered by the
 * authenticated user's id — never a client-supplied one).
 */
export async function updateProfileRow(
  changes: Pick<Profile, "displayName">
): Promise<Profile> {
  const { supabase, user } = await requireAuthContext();

  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: changes.displayName })
    .eq("id", user.id) // own row only — ownership filter, never unfiltered
    .select("*")
    .single();
  if (error) throw new ProfileError("database", describeError(error));
  return mapRow(data as ProfileRow);
}
