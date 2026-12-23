import { redirect } from "next/navigation";

import { AuthProvider } from "@/components/providers/auth-provider";
import { AuthReadyGate } from "@/components/providers/auth-ready-gate";
import { QueryProvider } from "@/components/providers/query-provider";
import { AppShell } from "@/components/layout/app-shell";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { proxyPolicy } from "@pongpakbn/auth/next";

import { isLocalDevAuth } from "@/lib/local-dev-auth";
import { getAuthConfig, getServerSession } from "@/lib/workspace-auth";

/**
 * Layout for the signed-in application pages (dashboard, expenses,
 * incomes, bills, budgets, settings). Auth pages (/login, /register)
 * live outside this group so they render full-page without the
 * sidebar and navigation. The AuthProvider supplies the session and
 * profile that the shell and finance data build on.
 *
 * Server-side guard (defense in depth): the proxy already bounces
 * signed-out requests, but a misconfigured matcher must never expose
 * the app shell on its own. The session is the Workspace access-token
 * cookie, verified against the identity provider's published keys (no
 * per-request call). Data stays RLS-scoped either way.
 */
export default async function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const config = isSupabaseConfigured ? getAuthConfig() : null;
  // Production never resolves to "open" (fail closed); only local dev without WDS_AUTH_* runs on demo data.
  const localDevAuth = isLocalDevAuth();
  const authConfigured = isSupabaseConfigured && (localDevAuth || proxyPolicy(config, process.env.NODE_ENV) !== "open");
  const session = config && !localDevAuth ? await getServerSession(config) : null;
  if (authConfigured && !localDevAuth && !session) redirect("/auth/login");

  return (
    <AuthProvider authConfigured={authConfigured} initialUser={session?.user ?? null}>
      <QueryProvider><AuthReadyGate><AppShell>{children}</AppShell></AuthReadyGate></QueryProvider>
    </AuthProvider>
  );
}
