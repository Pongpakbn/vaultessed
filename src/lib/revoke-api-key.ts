// Sign out answered 502: @pongpakbn/auth ends the session with POST <issuer>/auth/v1/logout but sends no `apikey`
// header, and Supabase refuses any /auth/v1 call without one (401 "No API key found"). This adds the publishable key
// to that one call. Remove it once the package sends the key itself.
import type { SupabaseEnv } from "@/lib/supabase/env";

export function withRevokeApiKey(issuerUrl: string, supabase: SupabaseEnv | null, fetchImpl: typeof fetch = fetch): typeof fetch {
  const logoutUrl = `${issuerUrl.replace(/\/$/, "")}/auth/v1/logout`;
  return (input, init) => {
    // A key only fits its own project, so it is never sent to another one.
    if (!supabase || !String(input).startsWith(logoutUrl) || new URL(supabase.url).origin !== new URL(issuerUrl).origin) {
      return fetchImpl(input, init);
    }
    const headers = new Headers(init?.headers);
    headers.set("apikey", supabase.publishableKey);
    return fetchImpl(input, { ...init, headers });
  };
}
