import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { FinanceProvider } from "@/components/providers/finance-provider";

/**
 * Shared application frame: fixed sidebar on desktop, header + bottom
 * navigation on mobile. Everything sits inside the FinanceProvider so
 * every page shares the same in-memory mock data.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <FinanceProvider>
      <div className="relative isolate min-h-svh bg-background">
        {/* Decorative grid band — strongest at the top, fading out
            below; sits behind every card via the negative z-index. */}
        <div
          aria-hidden="true"
          className="bg-grid-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-(--grid-fade-height)"
        />
        <Sidebar />
        <MobileNavigation />
        <main className="lg:pl-60">
          <div className="mx-auto w-full max-w-page px-4 pt-6 pb-24 md:px-6 lg:px-8 lg:pt-8 lg:pb-12">
            {children}
          </div>
        </main>
      </div>
    </FinanceProvider>
  );
}
