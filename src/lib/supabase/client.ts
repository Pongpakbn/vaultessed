// The browser's access token cache. The browser never talks to Supabase itself: all data goes through the Hono API
// (src/lib/api-client.ts).
//
// Sign-in is the Workspace's (@pongpakbn/auth). The browser never sees the refresh token: the cache asks the
// same-origin /auth/token route for the short-lived access token and the signed-in user.

import { createTokenCache, type TokenCache } from "@pongpakbn/auth/browser";

let tokenCache: TokenCache | null = null;

/** The shared in-memory token cache (one per tab). */
export function getTokenCache(): TokenCache {
  tokenCache ??= createTokenCache();
  return tokenCache;
}

export { isSupabaseConfigured, describeError } from "./env";
