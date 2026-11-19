import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { FinanceProvider } from "@/components/providers/finance-provider";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { AccountEntryDrafts } from "@/components/providers/entry-drafts-provider";

/**
 * Shared application frame: fixed sidebar on desktop, header + bottom
 * navigation on mobile. Everything sits inside the FinanceProvider so
 * every page shares the same profile state.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <FinanceProvider><AccountEntryDrafts>
        <div className="relative isolate min-h-svh bg-background-canvas">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-container-sm focus:bg-action-primary-default focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-action-primary-foreground"
          >
            ข้ามไปที่เนื้อหาหลัก
          </a>
          <Sidebar />
          <MobileNavigation />
          <main id="main-content" tabIndex={-1} className="outline-none lg:pl-60">
            <div className="mx-auto w-full max-w-page px-4 pt-6 pb-24 md:px-6 lg:px-8 lg:pt-8 lg:pb-12">
              <SectionNavigation />
              {children}
            </div>
          </main>
        </div>
    </AccountEntryDrafts></FinanceProvider>
  );
}
