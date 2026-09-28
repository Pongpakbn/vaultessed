// Profile data access against Supabase (single demo-user row).

import { getSupabase } from "@/lib/supabase-client";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Profile } from "@/types/finance";

type ProfileRow = {
  id: string;
  display_name: string;
  currency: string;
  /** Null on databases created before the column was added. */
  starting_balance: number | string | null;
};

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured — check .env.local");
  return supabase;
}

function mapRow(row: ProfileRow): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    currency: row.currency,
    startingBalance:
      row.starting_balance != null ? Number(row.starting_balance) : 30_000,
  };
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
  return mapRow(data as ProfileRow);
}

/** Updates the demo user's profile and returns the stored row. */
export async function updateProfileRow(
  changes: Partial<Pick<Profile, "displayName" | "currency" | "startingBalance">>
): Promise<Profile> {
  const payload: {
    display_name?: string;
    currency?: string;
    starting_balance?: number;
  } = {};
  if ("displayName" in changes) payload.display_name = changes.displayName;
  if ("currency" in changes) payload.currency = changes.currency;
  if ("startingBalance" in changes) {
    payload.starting_balance = changes.startingBalance;
  }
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
  return mapRow(data as ProfileRow);
}
