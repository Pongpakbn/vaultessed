// Service-role Supabase client for the bot — SERVER-SIDE PROCESS ONLY.
//
// DORMANT in this validation-only round: nothing imports it while the
// bot has no database connection. It exists for the database round,
// where every write goes through the shared expenses-core insert with
// a user_id resolved from the profiles.discord_user_id account link —
// never from user input. Never import this module (or the key) into
// any frontend/browser code.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { loadConfig } from "./config";

let client: SupabaseClient | null = null;

/** The shared service-role client (singleton). */
export function getBotSupabaseClient(): SupabaseClient {
  if (!client) {
    const config = loadConfig();
    if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
      throw new Error(
        "Supabase is not configured — set SUPABASE_URL and " +
          "SUPABASE_SERVICE_ROLE_KEY in discord-bot/.env (database round)."
      );
    }
    client = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: {
        // The bot has no user session — nothing to persist or refresh.
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return client;
}
