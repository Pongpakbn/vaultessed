"use client";

import { Sidebar as WdsSidebar, SidebarBrand, SidebarGroup, SidebarItem, useSidebarFrame } from "@pongpakbn/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-mark";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function Item({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  return <SidebarItem label={item.label} href={item.href} icon={<Icon aria-hidden="true" />} current={isActivePath(pathname, item.href)} />;
}

/**
 * The app's side menu, the design system's Sidebar laid out like riphsa's and the Workspace site's:
 * SidebarBrand with the app logo (the hand-drawn cards with a V, BrandMark, light and dark files), grouped items, settings pinned to
 * the bottom, a profile footer. The same on every page. ShellFrame passes it to SidebarFrame, which places it
 * (a sticky column on desktop, the phone drawer) and owns collapse: the Sidebar follows the frame, and the footer
 * reads `collapsed` from useSidebarFrame() (false in the drawer). Collapse/expand is SidebarTrigger in the panel header.
 */
export function Sidebar() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { user } = useAuth();
  const { collapsed } = useSidebarFrame();

  const menu = (
      <WdsSidebar
        linkAs={Link}
        header={<SidebarBrand logo={<BrandMark size={32} />} name={APP_NAME} />}
        footer={
          <Link
            href="/settings"
            aria-label={collapsed ? `${profile.displayName} · ${user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}` : undefined}
            className={cn(
              "flex items-center gap-3 rounded-control-md border-t p-2 pt-3 transition-colors hover:bg-interactive-selected",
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
