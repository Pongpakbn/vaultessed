import { AuthProvider } from "@/components/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";

/**
 * Layout for the signed-in application pages (dashboard, expenses,
 * incomes, bills, budgets, settings). Auth pages (/login, /register)
 * live outside this group so they render full-page without the
 * sidebar and navigation. The AuthProvider supplies the session and
 * profile that the shell and finance data build on.
 */
export default function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <AppShell>{children}</AppShell>
    </AuthProvider>
  );
}
