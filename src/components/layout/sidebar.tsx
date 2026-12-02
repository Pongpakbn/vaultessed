"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@pongpakbn/icons";
import { IconButton, Sidebar as WdsSidebar, SidebarBrand, SidebarGroup, SidebarItem, useSidebarFrame, useWdsI18n } from "@pongpakbn/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-mark";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { ThemeButton } from "@/components/layout/theme-button";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Collapse or expand the sidebar from inside it (desktop). Hidden in the phone drawer, where the panel header's menu
 *  button opens and closes the menu instead. */
function CollapseButton() {
  const { collapsed, inDrawer, toggle } = useSidebarFrame();
  const { t } = useWdsI18n();
  if (inDrawer) return null;
  return (
    <IconButton
      label={collapsed ? t.expandSidebar : t.collapseSidebar}
      icon={collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      variant="ghost"
      aria-expanded={!collapsed}
      onClick={toggle}
    />
  );
}

function Item({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  return <SidebarItem label={item.label} href={item.href} icon={<Icon aria-hidden="true" />} current={isActivePath(pathname, item.href)} />;
}

/**
 * The app's side menu, the design system's Sidebar laid out like riphsa's and the Workspace site's:
 * SidebarBrand with the app logo (the cat curled round a V coin on a white tile, BrandMark), grouped items, settings pinned to
 * the bottom, a profile footer with the theme button and logout. The same on every page. ShellFrame passes it to SidebarFrame, which places it
 * (a sticky column on desktop, the phone drawer) and owns collapse: the Sidebar follows the frame, and the footer
 * reads `collapsed` from useSidebarFrame() (false in the drawer). Collapse/expand is CollapseButton beside the brand
 * (under it in the rail); on phones the panel header's menu button opens the drawer.
 */
export function Sidebar() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { user } = useAuth();
  const { collapsed } = useSidebarFrame();

  const menu = (
      <WdsSidebar
        linkAs={Link}
        header={
          <div className={cn("flex w-full items-center gap-2", collapsed ? "flex-col" : "justify-between")}>
            <SidebarBrand logo={<BrandMark size={32} />} name={APP_NAME} />
            <CollapseButton />
          </div>
        }
        footer={
          <div className={cn("flex items-center gap-1 border-t pt-2", collapsed && "flex-col")}>
          <Link
            href="/settings"
            aria-label={collapsed ? `${profile.displayName} · ${user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}` : undefined}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-3 rounded-control-md p-2 transition-colors hover:bg-interactive-selected",
              collapsed && "justify-center px-0"
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background-subtle text-sm font-semibold text-text-secondary">
              {profile.displayName.trim().charAt(0) || "U"}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{profile.displayName}</span>
                <span className="block truncate text-xs text-text-secondary">{user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}</span>
              </span>
            )}
          </Link>
          <ThemeButton />
          {user ? <LogoutButton iconOnly /> : null}
          </div>
        }
      >
        <SidebarGroup>
          {NAV_ITEMS.map(item => <Item key={item.href} item={item} pathname={pathname} />)}
        </SidebarGroup>
        <SidebarGroup label="วางแผนและข้อมูล">
          {SECONDARY_NAV_ITEMS.map(item => <Item key={item.href} item={item} pathname={pathname} />)}
        </SidebarGroup>
        <SidebarGroup className="mt-auto">
          <Item item={SETTINGS_NAV_ITEM} pathname={pathname} />
        </SidebarGroup>
      </WdsSidebar>
  );
  return menu;
}
