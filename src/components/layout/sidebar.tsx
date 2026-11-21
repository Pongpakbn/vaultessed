"use client";

import { PlusIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-mark";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      prefetch
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 items-center gap-3 rounded-control-md px-3 py-2 text-sm transition-colors",
        active
          ? "bg-action-primary-subtle font-medium text-text-brand"
          : "text-text-secondary hover:bg-interactive-selected hover:text-text-primary"
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

/** Desktop sidebar — hidden below the `lg` breakpoint. */
export function Sidebar() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { user } = useAuth();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-surface-card lg:flex">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <BrandMark size={32} />
        <span className="text-sm font-semibold">{APP_NAME}</span>
      </div>

      <div className="px-4 pb-2">
        <Link href="/#quick-entry" className={cn(buttonVariants(), "h-11 w-full")}>
          <PlusIcon className="size-4" aria-hidden="true" /> เพิ่มรายการเอง
        </Link>
      </div>

      <nav className="flex flex-1 flex-col overflow-y-auto px-3 py-3" aria-label="เมนูหลัก">
        <div className="space-y-1">
          {NAV_ITEMS.map(item => <NavLink key={item.href} item={item} pathname={pathname} />)}
        </div>
        <p className="px-3 pt-6 pb-2 text-caption text-text-secondary">วางแผนและข้อมูล</p>
        <div className="space-y-1">
          {SECONDARY_NAV_ITEMS.map(item => <NavLink key={item.href} item={item} pathname={pathname} />)}
        </div>
        <div className="mt-auto pt-4">
          <NavLink item={SETTINGS_NAV_ITEM} pathname={pathname} />
        </div>
      </nav>

      <div className="border-t p-3">
        <ThemeToggle className="mb-2" />
        <Link
          href="/settings"
          className="flex items-center gap-3 rounded-control-md p-2 transition-colors hover:bg-interactive-selected"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background-subtle text-sm font-semibold text-text-secondary">
            {profile.displayName.trim().charAt(0) || "U"}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">
              {profile.displayName}
            </span>
            <span className="block truncate text-xs text-text-secondary">
              {user ? "โปรไฟล์และบัญชี" : "โหมดตัวอย่าง"}
            </span>
          </span>
        </Link>
      </div>
    </aside>
  );
}
