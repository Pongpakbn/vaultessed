import { NavigationLockProvider } from "@/components/layout/navigation-lock";
import { ShellFrame } from "@/components/layout/shell-frame";
import { FinanceProvider } from "@/components/providers/finance-provider";
import { AccountEntryDrafts } from "@/components/providers/entry-drafts-provider";

/**
 * Shared application frame (ShellFrame, the design system's inset SidebarFrame): sidebar + the panel header on every page, bottom navigation on phones. Everything sits inside the FinanceProvider so
 * every page shares the same profile state.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <FinanceProvider><AccountEntryDrafts>
        <NavigationLockProvider><ShellFrame>{children}</ShellFrame></NavigationLockProvider>
    </AccountEntryDrafts></FinanceProvider>
  );
}
