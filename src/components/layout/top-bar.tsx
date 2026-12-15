"use client";

import { usePathname } from "next/navigation";
import { MenuIcon } from "@pongpakbn/icons";
import { Breadcrumb as WdsBreadcrumb, SidebarTrigger, ThemeToggle as WdsThemeToggle } from "@pongpakbn/ui";

import { GlobalAttentionBell } from "@/components/dashboard/attention-bell";
import { LockedLink } from "@/components/layout/navigation-lock";
import { useTheme } from "@/components/providers/theme-provider";
import { breadcrumbsFor } from "@/lib/breadcrumbs";

/** Where you are, from the sidebar's pages down: every crumb but the last is a link back up. */
export function Breadcrumb() {
  const crumbs = breadcrumbsFor(usePathname());
  // One crumb would only repeat the page title and the sidebar, so a trail shows only where there is a level to go up to.
  if (crumbs.length < 2) return null;
  return <WdsBreadcrumb items={crumbs} linkAs={LockedLink} />;
}

/**
 * Light/dark in one tap. The design system's ThemeToggle follows the painted theme (data-theme on <html>), so this
 * button and the profile menu's switch never disagree even when the preference is "system".
 */
export function ThemeToggle() {
  const { setPreference } = useTheme();
  return <WdsThemeToggle onChange={setPreference} />;
}

/**
 * Collapse or expand the sidebar. From lg up only: below it there is no sidebar to collapse (the bottom bar replaces it).
 * The menu icon, not the design system's panel icon: that one looks like a page icon beside the breadcrumb.
 */
export function SidebarToggle() {
  return (
    <span className="hidden lg:inline-flex">
      <SidebarTrigger icon={<MenuIcon />} />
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
