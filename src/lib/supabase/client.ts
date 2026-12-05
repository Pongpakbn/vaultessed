// Supabase browser client — the ONLY place a browser-side client is
// created. Singleton: every caller shares one instance.
//
// Sign-in is the Workspace's (@pongpakbn/auth). The browser never sees the refresh token: this client asks the
// same-origin /auth/token route for the short-lived access token and sends it with every data request, so RLS
// still reads auth.uid() from it. `supabase.auth` is not available on this client — use getTokenCache() for the user.
//
// Returns null (and the app falls back to mock mode) when Supabase is
// not configured. Never hardcode credentials here — see env.ts.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createTokenCache, type TokenCache } from "@pongpakbn/auth/browser";

import { getSupabaseEnv } from "./env";

let client: SupabaseClient | null = null;
let tokenCache: TokenCache | null = null;

/** The shared in-memory token cache (one per tab). */
export function getTokenCache(): TokenCache {
  tokenCache ??= createTokenCache();
  return tokenCache;
}

/** The shared browser client, or null when Supabase is not configured. */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const env = getSupabaseEnv();
  if (!env) return null;
  client ??= createClient(env.url, env.publishableKey, {
    accessToken: async () => getTokenCache().getAccessToken(),
  });
  return client;
}

export { isSupabaseConfigured, describeError } from "./env";
