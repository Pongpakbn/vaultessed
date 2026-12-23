"use client";

import { SidebarFrame, SidebarInset, SidebarInsetHeader } from "@pongpakbn/ui";

import { DemoModeProvider } from "@/components/layout/demo-mode";
import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { BrandMark } from "@/components/layout/brand-mark";
import { Sidebar } from "@/components/layout/sidebar";
import { Breadcrumb, SidebarToggle, TopBarActions } from "@/components/layout/top-bar";
import { APP_NAME } from "@/lib/navigation";

// The collapse choice stays under the same key as before, so a device keeps it across this change.
const COLLAPSED_KEY = "vaultessed:sidebar-collapsed";

/**
 * The app frame, the design system's Inset Content layout (SidebarFrame), the same as riphsa and the Workspace site:
 * the sidebar on the subtle background (a drawer on phones) and the page as a rounded, viewport-high panel beside it
 * from lg up that scrolls itself. The frame owns the sidebar column, the phone drawer and the collapse state
 * (remembered on the device; until chosen it starts collapsed below xl). The panel's top bar shows at every size:
 * the app name (below lg) or the sidebar toggle and breadcrumb (from lg) on the left, the theme toggle and the attention bell on the right. Logout is the icon beside the user in the sidebar footer (and on the
 * "More" page on phones). Bottom navigation on phones.
 */
export function ShellFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Before the frame, which draws the sidebar ahead of its children: the first Tab on a page must land here. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-tooltip focus:rounded-container-sm focus:bg-action-primary-default focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-action-primary-foreground"
      >
        Skip to main content
      </a>
      <SidebarFrame
        variant="inset"
        scroll="panel"
        storageKey={COLLAPSED_KEY}
        drawerTitle="Main menu"
        drawerDescription={`All pages of ${APP_NAME}`}
        sidebar={<Sidebar />}
        className="relative isolate"
      >
        <SidebarInset>
          {/* No menu button at any size: from lg the sidebar is on screen; below lg the bottom bar and its "More" page
              already reach every page. The bar shows at every size: the app name below lg (no sidebar brand there), the
              breadcrumb from lg up; theme and bell on the right either way. */}
          <SidebarInsetHeader
            trigger={false}
            leading={<span className="hidden min-w-0 items-center gap-2 lg:flex"><SidebarToggle /><Breadcrumb /></span>}
            title={<span className="flex items-center gap-2 lg:hidden"><BrandMark size={32} />{APP_NAME}</span>}
            titleAs="div"
            divider={false}
          >
            <TopBarActions />
          </SidebarInsetHeader>
          {/* wds-allow: the skip link target, focused only by script, so it needs no ring */}
          <main id="main-content" tabIndex={-1} className="outline-none">
            <div className="mx-auto w-full max-w-page px-4 pt-6 pb-28 md:px-6 lg:px-8 lg:pt-8 lg:pb-12 2xl:px-10">
              <DemoModeProvider>{children}</DemoModeProvider>
            </div>
          </main>
        </SidebarInset>
        <MobileNavigation />
      </SidebarFrame>
    </>
  );
}
