import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { FinanceProvider } from "@/components/providers/finance-provider";
import { PendingCountProvider } from "@/components/providers/pending-count-provider";

/**
 * Shared application frame: fixed sidebar on desktop, header + bottom
 * navigation on mobile. Everything sits inside the FinanceProvider so
 * every page shares the same in-memory mock data.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <FinanceProvider>
      <PendingCountProvider>
        <div className="relative isolate min-h-svh bg-background">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
          >
            ข้ามไปที่เนื้อหาหลัก
          </a>
          {/* Decorative grid band — strongest at the top, fading out
              below; sits behind every card via the negative z-index. */}
          <div
            aria-hidden="true"
            className="bg-grid-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-(--grid-fade-height)"
          />
          <Sidebar />
          <MobileNavigation />
          <main id="main-content" tabIndex={-1} className="outline-none lg:pl-60">
            <div className="mx-auto w-full max-w-page px-4 pt-6 pb-24 md:px-6 lg:px-8 lg:pt-8 lg:pb-12">
              {children}
            </div>
          </main>
        </div>
      </PendingCountProvider>
    </FinanceProvider>
  );
}
