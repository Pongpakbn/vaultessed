// Service-role Supabase client for server-side integrations with no
// user session (username lookup at login, account deletion) — SERVER-SIDE PROCESS ONLY.
//
// The service-role key bypasses RLS, so it must NEVER reach the
// browser: never import this module (or read the key) from a Client
// Component, and never prefix the variable with NEXT_PUBLIC_. Every
// write through this client takes user_id from the verified session of
// the request — never from request payloads.
//
// Singleton: the key has no per-request state (unlike the cookie-bound
// client in server.ts), so one instance serves the whole process.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseEnv } from "./env";

let client: SupabaseClient | null = null;

/** Error thrown (and logged, never shown to users) when the
 *  server environment cannot serve service-role requests. */
export const SERVICE_ROLE_NOT_CONFIGURED_MESSAGE =
  "Supabase service role is not configured — set SUPABASE_SERVICE_ROLE_KEY " +
  "in .env.local (server-side only, never NEXT_PUBLIC_)";

/** The shared service-role client. Throws a readable error when the
 *  key is missing — callers treat that as a 503-style failure. */
export function getSupabaseServiceRoleClient(): SupabaseClient {
  if (!client) {
    const env = getSupabaseEnv();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!env || !serviceRoleKey) {
      throw new Error(SERVICE_ROLE_NOT_CONFIGURED_MESSAGE);
    }
    client = createClient(env.url, serviceRoleKey, {
      auth: {
        // Webhooks have no user session — nothing to persist/refresh.
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return client;
}
