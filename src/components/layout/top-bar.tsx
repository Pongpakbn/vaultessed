"use client";

import { Fragment, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { ChevronRightIcon, MoonIcon, SunIcon } from "@pongpakbn/icons";
import { IconButton, useSidebarFrame, useWdsI18n } from "@pongpakbn/ui";

import { GlobalAttentionBell } from "@/components/dashboard/attention-bell";
import { LockedLink } from "@/components/layout/navigation-lock";
import { useTheme } from "@/components/providers/theme-provider";
import { SidebarPanelIcon } from "@/components/shared/app-icons";
import { breadcrumbsFor } from "@/lib/breadcrumbs";

/** Where you are, from the sidebar's pages down: every crumb but the last is a link back up. */
export function Breadcrumb() {
  const crumbs = breadcrumbsFor(usePathname());
  // One crumb would only repeat the page title and the sidebar, so a trail shows only where there is a level to go up to.
  if (crumbs.length < 2) return null;
  return (
    <nav aria-label="เส้นทางหน้า" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => (
          <Fragment key={crumb.label}>
            {index > 0 && <li aria-hidden="true" className="shrink-0 text-text-secondary"><ChevronRightIcon size="sm" /></li>}
            <li className="min-w-0 truncate">
              {crumb.href ? (
                <LockedLink href={crumb.href} className="text-text-secondary hover:text-text-primary hover:underline">{crumb.label}</LockedLink>
              ) : (
                <span aria-current="page" className="font-medium text-text-primary">{crumb.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

/** Follows the painted theme (data-theme on <html>), so the profile menu's switch and this button never disagree. */
function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const isDarkNow = () => document.documentElement.getAttribute("data-theme") === "dark";

/**
 * Light/dark in one tap. "system" can resolve to either, so the icon follows the page's data-theme, which is
 * what is actually painted, not the stored preference. The server snapshot is light: the icon corrects on hydrate.
 */
export function ThemeToggle() {
  const { setPreference } = useTheme();
  const dark = useSyncExternalStore(subscribeToTheme, isDarkNow, () => false);
  return (
    <IconButton
      label={dark ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
      icon={dark ? <SunIcon /> : <MoonIcon />}
      variant="ghost"
      onClick={() => setPreference(dark ? "light" : "dark")}
    />
  );
}

/** Collapse or expand the sidebar. From lg up only: below it there is no sidebar to collapse (the bottom bar replaces it). */
export function SidebarToggle() {
  const { collapsed, toggle } = useSidebarFrame();
  const { t } = useWdsI18n();
  return (
    <span className="hidden lg:inline-flex">
      <IconButton label={collapsed ? t.expandSidebar : t.collapseSidebar} icon={<SidebarPanelIcon open={!collapsed} />} variant="ghost" aria-expanded={!collapsed} onClick={toggle} />
    </span>
  );
}

/** Right end of the top bar: theme, then the attention bell. */
export function TopBarActions() {
  return (
    <div className="flex items-center gap-1.5">
      <ThemeToggle />
      <GlobalAttentionBell />
    </div>
  );
}
