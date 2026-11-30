"use client";

import { MoonIcon, SunIcon } from "@pongpakbn/icons";
import { IconButton, SidebarFrame, SidebarInset, SidebarInsetHeader } from "@pongpakbn/ui";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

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

/**
 * Whether the page's own h1 reads the same as the header title and is on screen below the sticky header. The header
 * then hides its title, so the name is not shown twice, and brings it back once the h1 scrolls under the header. The
 * h1 can appear or change after the first render (skeletons, client navigation), so the main element is watched.
 * When no h1 matches (e.g. the dashboard's greeting), the header keeps its title.
 */
function usePageHeadingVisible(pathname: string, title: string) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const main = document.getElementById("main-content");
    if (!main) return;
    let heading: Element | null = null;
    let intersection: IntersectionObserver | null = null;
    const watch = () => {
      const next = [...main.querySelectorAll("h1")].find((h1) => h1.textContent?.trim() === title) ?? null;
      if (next === heading) return;
      heading = next;
      intersection?.disconnect();
      intersection = null;
      if (!next) {
        setVisible(false);
        return;
      }
      const headerHeight = document.querySelector("[data-slot=sidebar-inset-header]")?.getBoundingClientRect().height ?? 0;
      intersection = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
        rootMargin: `-${Math.round(headerHeight)}px 0px 0px 0px`,
      });
      intersection.observe(next);
    };
    watch();
    const mutations = new MutationObserver(watch);
    mutations.observe(main, { childList: true, subtree: true, characterData: true });
    return () => {
      mutations.disconnect();
      intersection?.disconnect();
    };
  }, [pathname, title]);
  return visible;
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
 * page: the menu button (SidebarTrigger, phones only: from lg the collapse button sits in the sidebar), the section title
 * and the theme button. Page-specific actions stay in each
 * page's PageHeader. Bottom navigation on phones.
 */
export function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const title = titleFor(pathname);
  const headingVisible = usePageHeadingVisible(pathname, title);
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
        <SidebarInsetHeader
          title={
            <span
              aria-hidden={headingVisible || undefined}
              className={`transition-opacity duration-moderate ${headingVisible ? "opacity-0" : "opacity-100"}`}
            >
              {title}
            </span>
          }
          titleAs="p"
          className="lg:[&>[data-slot=sidebar-trigger]]:hidden"
        >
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
