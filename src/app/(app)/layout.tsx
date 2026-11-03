import { redirect } from "next/navigation";

import { AuthProvider } from "@/components/providers/auth-provider";
import { AuthReadyGate } from "@/components/providers/auth-ready-gate";
import { AppShell } from "@/components/layout/app-shell";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Layout for the signed-in application pages (dashboard, expenses,
 * incomes, bills, budgets, settings). Auth pages (/login, /register)
 * live outside this group so they render full-page without the
 * sidebar and navigation. The AuthProvider supplies the session and
 * profile that the shell and finance data build on.
 *
 * Server-side guard (defense in depth): the proxy already bounces
 * signed-out requests, but a misconfigured matcher must never expose
 * the app shell on its own. getSession() reads this request's cookies
 * with no network round-trip — the proxy's getUser() validated (and
 * refreshed) the very same token moments ago. Data stays RLS-scoped
 * either way.
 */
export default async function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      redirect("/login");
    }
  }

  return (
    <AuthProvider>
      <AuthReadyGate><AppShell>{children}</AppShell></AuthReadyGate>
    </AuthProvider>
  );
}
