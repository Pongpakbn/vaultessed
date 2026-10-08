// Supabase server client for App Router server code (Server Components,
// Route Handlers, Server Functions). One client PER REQUEST — bound to
// that request's cookies — never cached in a module-level variable.
//
// `cookies()` is async in this Next.js version and must be awaited.
//
// `updateSession` is the proxy (middleware) variant: it binds to the
// incoming NextRequest, refreshes auth tokens via getUser(), and
// returns a response that carries the refreshed cookies.

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv, SUPABASE_NOT_CONFIGURED_MESSAGE } from "./env";

/**
 * Creates a Supabase client bound to the current request's cookies.
 * Call it inside the request being handled — do not store it.
 *
 * Throws a readable error when Supabase env vars are missing.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const env = getSupabaseEnv();
  if (!env) throw new Error(SUPABASE_NOT_CONFIGURED_MESSAGE);

  const cookieStore = await cookies();

  return createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Setting cookies throws inside Server Components (render-time).
          // Safe to ignore here: the auth refresh is retried by middleware
          // or by the Server Function / Route Handler that can set cookies.
        }
      },
    },
  });
}

/**
 * Proxy/middleware session helper: validates (and refreshes) the auth
 * session for an incoming request and returns the user plus a response
 * that carries any refreshed cookies back to the browser.
 *
 * When Supabase is not configured (pure frontend demo) it is a no-op
 * returning user=null without touching cookies.
 *
 * `extraRequestHeaders` are forwarded to the page render alongside
 * the (possibly refreshed) cookies.
 */
export async function updateSession(
  request: NextRequest,
  extraRequestHeaders: Record<string, string> = {}
): Promise<{ response: NextResponse; user: User | null }> {
  // Rebuilt after a token refresh so rendering sees the refreshed
  // cookies (request.cookies.set writes the cookie header) together
  // with the extra headers, e.g. the CSP nonce.
  const forward = () => {
    const headers = new Headers(request.headers);
    for (const [name, value] of Object.entries(extraRequestHeaders)) {
      headers.set(name, value);
    }
    return NextResponse.next({ request: { headers } });
  };
  let response = forward();

  const env = getSupabaseEnv();
  if (!env) return { response, user: null };

  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        // Make refreshed cookies visible to downstream handlers…
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        // …and replay the response so it picks up the updated request,
        // then queue the Set-Cookie headers for the browser.
        response = forward();
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // IMPORTANT: no logic between createServerClient and getUser —
  // refresh tokens are only persisted when getUser actually runs.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user };
}
