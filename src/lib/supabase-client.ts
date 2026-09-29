// Compatibility shim — the real implementation moved to
// src/lib/supabase/client.ts (browser) and src/lib/supabase/server.ts.
//
// Kept so existing repositories (income/bill/budget/profile) keep
// compiling untouched while expenses migrates to the new data layer.
// Remove this file once every repository imports from @/lib/supabase/*.

export {
  getSupabaseBrowserClient as getSupabase,
  isSupabaseConfigured,
  describeError,
} from "@/lib/supabase/client";
