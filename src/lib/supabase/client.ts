// Supabase browser client — the ONLY place a browser-side client is
// created. Singleton: every caller shares one instance so auth state
// and sessions stay consistent.
//
// Returns null (and the app falls back to mock mode) when Supabase is
// not configured. Never hardcode credentials here — see env.ts.

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseEnv, SUPABASE_NOT_CONFIGURED_MESSAGE } from "./env";

let client: SupabaseClient | null = null;

/** The shared browser client, or null when Supabase is not configured. */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const env = getSupabaseEnv();
  if (!env) return null;
  client ??= createBrowserClient(env.url, env.publishableKey);
  return client;
}

/** Like getSupabaseBrowserClient, but throws a clear error instead. */
export function requireSupabaseBrowserClient(): SupabaseClient {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);
  return supabase;
}

export { isSupabaseConfigured, describeError } from "./env";
