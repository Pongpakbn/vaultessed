// Shared Supabase environment resolution — used by both the browser
// client (client.ts) and the server client (server.ts) so the two can
// never drift apart on which variables they read.
//
// Configure via .env.local:
//   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
//   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable (formerly anon) key>
//
// The legacy name NEXT_PUBLIC_SUPABASE_ANON_KEY is still accepted so
// existing .env.local files keep working during the rename.

export type SupabaseEnv = {
  url: string;
  publishableKey: string;
};

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when both public credentials are present in the environment. */
export const isSupabaseConfigured = Boolean(url && publishableKey);

/** The public credentials, or null when Supabase is not configured. */
export function getSupabaseEnv(): SupabaseEnv | null {
  if (!isSupabaseConfigured) return null;
  return { url: url!, publishableKey: publishableKey! };
}

/** Error shown when a Supabase-dependent path runs without credentials. */
export const SUPABASE_NOT_CONFIGURED_MESSAGE =
  "Supabase is not configured — set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local";

/** Human-readable message from an unknown thrown error. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return "Something went wrong. Please try again";
}
