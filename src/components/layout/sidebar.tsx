"use client";

import { displayEmail } from "@/lib/user-email";
import { LogOutIcon, SettingsIcon, UserIcon } from "@pongpakbn/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Sidebar as WdsSidebar, SidebarBrand, SidebarGroup, SidebarItem, useSidebarFrame } from "@pongpakbn/ui";

import { LockedLink, useNavigationLock } from "@/components/layout/navigation-lock";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { ProfileManager } from "@/components/layout/profile-manager";
import { BrandMark } from "@/components/layout/brand-mark";
import { ProfileAvatar } from "@/components/layout/profile-avatar";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS, PLAN_NAV_ITEMS, REPORTS_NAV_ITEM, SETTINGS_NAV_ITEM, type NavItem } from "@/lib/navigation";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

function Item({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  return <SidebarItem label={item.label} href={item.href} icon={<Icon aria-hidden="true" />} current={isActivePath(pathname, item.href)} />;
}

/**
 * The app's side menu, the design system's Sidebar laid out like riphsa's and the Workspace site's:
 * SidebarBrand with the app logo (the cat curled round a V coin on a white tile, BrandMark), grouped items, settings pinned to
 * the bottom, a profile footer with the profile menu. The same on every page. ShellFrame passes it to SidebarFrame, which places it
 * (a sticky column on desktop, the phone drawer) and owns collapse: the Sidebar follows the frame, and the footer
 * reads `collapsed` from useSidebarFrame() (false in the drawer). Collapse/expand is the top bar's SidebarToggle; on phones the panel header's menu button opens the drawer.
 */
export function Sidebar() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { user, signOut } = useAuth();
  const { collapsed } = useSidebarFrame();
  const [pickerOpen, setPickerOpen] = useState(false);
  const router = useRouter();
  const { guard } = useNavigationLock();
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
          <span className="block truncate whitespace-nowrap text-sm font-medium">{profile.displayName}</span>
          <span className="block truncate whitespace-nowrap text-xs text-text-secondary">{user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}</span>
        </span>
      )}
    </>
  );

  const menu = (
      <WdsSidebar
        linkAs={LockedLink}
        header={
          <div className={cn("flex w-full items-center gap-2", collapsed ? "flex-col" : "justify-between")}>
            <SidebarBrand logo={<BrandMark size={32} />} name={APP_NAME} />
          </div>
        }
        footer={
          <div className={cn("flex items-center gap-1 border-t pt-2", collapsed && "flex-col")}>
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={profileLabel} className={profileClass}>{profileInner}</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="min-w-60">
                <DropdownMenuLabel>
                  <span className="block text-text-primary">{profile.displayName}</span>
                  {displayEmail(user.email) && <span className="block text-xs text-text-secondary" lang="en" dir="ltr">{displayEmail(user.email)}</span>}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* No asChild: the design system's DropdownMenuItem renders icon and label as several children, which a Slot rejects. */}
                <DropdownMenuItem icon={<UserIcon size="sm" />} onSelect={() => setPickerOpen(true)}>
                  จัดการโปรไฟล์
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem icon={<LogOutIcon size="sm" />} onSelect={() => void handleSignOut()}>
                  ออกจากระบบ
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label={profileLabel} className={profileClass}>{profileInner}</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="min-w-60">
                <DropdownMenuLabel>
                  <span className="block text-text-primary">{profile.displayName}</span>
                  <span className="block text-xs text-text-secondary">โหมดตัวอย่าง</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* Goes through the navigation lock, like every other link in the shell. */}
                <DropdownMenuItem icon={<SettingsIcon size="sm" />} onSelect={() => guard(() => router.push("/settings"))}>
                  ตั้งค่า
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {user && <ProfileManager open={pickerOpen} onOpenChange={setPickerOpen} user={user} />}
          </div>
        }
      >
        <SidebarGroup>
          {NAV_ITEMS.map(item => <Item key={item.href} item={item} pathname={pathname} />)}
        </SidebarGroup>
        <SidebarGroup>
          {PLAN_NAV_ITEMS.map(item => <Item key={item.href} item={item} pathname={pathname} />)}
        </SidebarGroup>
        <SidebarGroup>
          <Item item={REPORTS_NAV_ITEM} pathname={pathname} />
        </SidebarGroup>
        <SidebarGroup className="mt-auto">
          <Item item={SETTINGS_NAV_ITEM} pathname={pathname} />
        </SidebarGroup>
      </WdsSidebar>
  );
  return menu;
}
