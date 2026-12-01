"use client";

import { MoonIcon, SunIcon } from "@pongpakbn/icons";
import { IconButton, SidebarFrame, SidebarInset, SidebarInsetHeader } from "@pongpakbn/ui";
import { usePathname } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";

import { DemoModeProvider } from "@/components/layout/demo-mode";
import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { useTheme } from "@/components/providers/theme-provider";
import { APP_NAME, isActivePath, MORE_ITEMS, MOBILE_TABS, NAV_ITEMS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM } from "@/lib/navigation";

// media query, hydration-safe (server snapshot = false)
function useMediaQuery(query: string) {
  const subscribe = useCallback((onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

const TITLE_ITEMS = [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, ...MORE_ITEMS, ...MOBILE_TABS];
function titleFor(pathname: string) {
  return TITLE_ITEMS.find(item => isActivePath(pathname, item.href))?.label ?? APP_NAME;
}

function ThemeButton() {
  const { preference, setPreference } = useTheme();
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  const dark = preference === "dark" || (preference === "system" && systemDark);
  return (
    <IconButton
      label={dark ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
      icon={dark ? <SunIcon /> : <MoonIcon />}
      variant="ghost"
      onClick={() => setPreference(dark ? "light" : "dark")}
    />
  );
}

// The collapse choice stays under the same key as before, so a device keeps it across this change.
const COLLAPSED_KEY = "vaultessed:sidebar-collapsed";

/**
 * The app frame, the design system's Inset Content layout (SidebarFrame), the same as riphsa and the Workspace site:
 * the sidebar on the subtle background (a drawer on phones) and the page as a rounded, viewport-high panel beside it
 * from lg up that scrolls itself. The frame owns the sidebar column, the phone drawer and the collapse state
 * (remembered on the device; until chosen it starts collapsed below xl). The panel's header is identical on every
 * page: the section title and the theme button (the menu button is hidden: see the header below). Page-specific actions stay in each
 * page's PageHeader. Bottom navigation on phones.
 */
export function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <SidebarFrame
      variant="inset"
      scroll="panel"
      storageKey={COLLAPSED_KEY}
      drawerTitle="เมนูหลัก"
      drawerDescription={`ทุกหน้าของ ${APP_NAME}`}
      sidebar={<Sidebar />}
      className="relative isolate"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-container-sm focus:bg-action-primary-default focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-action-primary-foreground"
      >
        ข้ามไปที่เนื้อหาหลัก
      </a>
      <SidebarInset>
        {/* No menu button at any size: from lg the sidebar is on screen; below lg the bottom bar and its "เพิ่มเติม" page
            already reach every page, and a drawer with the same links was a third way to the same places. */}
        <SidebarInsetHeader title={titleFor(pathname)} titleAs="p" className="[&>[data-slot=sidebar-trigger]]:hidden">
          <ThemeButton />
        </SidebarInsetHeader>
        <main id="main-content" tabIndex={-1} className="outline-none">
          <div className="mx-auto w-full max-w-page px-4 pt-6 pb-24 md:px-6 lg:px-8 lg:pt-8 lg:pb-12 2xl:px-10">
            <DemoModeProvider>{children}</DemoModeProvider>
          </div>
        </main>
      </SidebarInset>
      <MobileNavigation />
    </SidebarFrame>
  );
}
