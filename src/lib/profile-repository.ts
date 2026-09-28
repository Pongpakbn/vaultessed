// Profile data access against Supabase (single demo-user row).

import { getSupabase } from "@/lib/supabase-client";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Profile } from "@/types/finance";

type ProfileRow = {
  id: string;
  display_name: string;
  currency: string;
};

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured — check .env.local");
  return supabase;
}

/** The demo user's profile, or null when the row does not exist yet. */
export async function fetchProfile(): Promise<Profile | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", MOCK_USER_ID)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as ProfileRow;
  return {
    id: row.id,
    displayName: row.display_name,
    currency: row.currency,
  };
}

/** Updates the demo user's profile and returns the stored row. */
export async function updateProfileRow(
  changes: Partial<Pick<Profile, "displayName" | "currency">>
): Promise<Profile> {
  const payload: { display_name?: string; currency?: string } = {};
  if ("displayName" in changes) payload.display_name = changes.displayName;
  if ("currency" in changes) payload.currency = changes.currency;
  if (Object.keys(payload).length === 0) {
    throw new Error("updateProfileRow: nothing to update");
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .update(payload)
    .eq("id", MOCK_USER_ID)
    .select("*")
    .single();
  if (error) throw error;
  const row = data as ProfileRow;
  return {
    id: row.id,
    displayName: row.display_name,
    currency: row.currency,
  };
}
