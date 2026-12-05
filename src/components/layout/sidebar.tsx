"use client";

import { ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon, LogOutIcon, SettingsIcon, UserIcon } from "@pongpakbn/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, IconButton, Sidebar as WdsSidebar, SidebarBrand, SidebarGroup, SidebarItem, useSidebarFrame, useWdsI18n } from "@pongpakbn/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { AvatarPicker } from "@/components/layout/avatar-picker";
import { BrandMark } from "@/components/layout/brand-mark";
import { ProfileAvatar } from "@/components/layout/profile-avatar";
import { ThemeButton } from "@/components/layout/theme-button";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, type NavItem } from "@/lib/navigation";
import { notify } from "@/lib/notify";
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
  const router = useRouter();
  const { profile } = useFinance();
  const { user, signOut } = useAuth();
  const { collapsed } = useSidebarFrame();
  const [pickerOpen, setPickerOpen] = useState(false);

  async function handleSignOut() {
    try {
      await signOut();
    } catch {
      notify.error("ออกจากระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    }
  }

  const profileLabel = collapsed ? `${profile.displayName} · ${user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}` : undefined;
  const profileClass = cn(
    "flex min-w-0 flex-1 items-center gap-3 rounded-control-md p-2 text-left transition-colors hover:bg-interactive-selected",
    collapsed && "justify-center px-0"
  );
  const profileInner = (
    <>
      <ProfileAvatar avatar={user?.avatar} name={profile.displayName} />
      {!collapsed && (
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{profile.displayName}</span>
          <span className="block truncate text-xs text-text-secondary">{user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}</span>
        </span>
      )}
    </>
  );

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
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={profileLabel} className={profileClass}>{profileInner}</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top">
                <DropdownMenuLabel>
                  <span className="block text-text-primary">{profile.displayName}</span>
                  {user.email && !user.email.endsWith(".invalid") && <span className="block text-xs text-text-secondary" lang="en" dir="ltr">{user.email}</span>}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* No asChild: the design system's DropdownMenuItem renders icon and label as several children, which a Slot rejects. */}
                {/* /auth/account is a route handler that redirects off-site: a full navigation, not router.push. */}
                <DropdownMenuItem icon={<UserIcon size="sm" />} onSelect={() => setPickerOpen(true)}>
                  เปลี่ยนรูปโปรไฟล์
                </DropdownMenuItem>
                <DropdownMenuItem icon={<ExternalLinkIcon size="sm" />} onSelect={() => window.location.assign("/auth/account")}>
                  แก้ไขโปรไฟล์ที่ Workspace
                </DropdownMenuItem>
                <DropdownMenuItem icon={<SettingsIcon size="sm" />} onSelect={() => router.push("/settings")}>
                  ตั้งค่า
                </DropdownMenuItem>
                <DropdownMenuItem icon={<LogOutIcon size="sm" />} onSelect={() => void handleSignOut()}>
                  ออกจากระบบ
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link href="/settings" aria-label={profileLabel} className={profileClass}>{profileInner}</Link>
          )}
          <ThemeButton />
          {user && <AvatarPicker open={pickerOpen} onOpenChange={setPickerOpen} current={user.avatar} />}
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
