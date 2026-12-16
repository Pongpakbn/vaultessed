// Profile data-access layer — the ONLY module that queries the
// profiles table. Rows are strictly the signed-in user's own: the RLS
// policies (003_profiles_for_auth.sql) enforce auth.uid() = id and
// every write filters by the authenticated user's id as well.
//
// Error taxonomy mirrors @/lib/data/expenses.

import { api, ApiError, toApiError } from "@/lib/api-client";
export { fallbackProfile } from "@/domain/profile";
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

// ---------- API errors ----------

async function call<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (error) {
    if (!(error instanceof ApiError)) throw new ProfileError("database", error instanceof Error ? error.message : "request failed");
    if (error.status === 401) throw new ProfileError("not_authenticated", "Profile access requires a signed-in user (auth session missing)");
    throw new ProfileError("database", error.message);
  }
}
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

// ---------- Public API ----------

/** The signed-in user's profile, or null when the row does not exist. */
export async function getProfile(): Promise<Profile | null> {
  return call(async () => (await (await ok(await api.profile.$get())).json()) as Profile | null);
}

/**
 * Returns the signed-in user's profile, creating it when missing.
 *
 * Normally the on_auth_user_created trigger already inserted the row at signup; this covers signups that
 * happened before the trigger existed. Never overwrites an existing row.
 */
export async function ensureProfile(): Promise<Profile> {
  return call(async () => (await (await ok(await api.profile.$post())).json()) as Profile);
}

/** Updates the signed-in user's own profile. */
export async function updateProfileRow(changes: Pick<Profile, "displayName">): Promise<Profile> {
  return call(async () => (await (await ok(await api.profile.$patch({ json: { displayName: changes.displayName } }))).json()) as Profile);
}
