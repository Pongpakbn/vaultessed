"use client";

import { PlusIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-mark";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/** Desktop sidebar — hidden below the `lg` breakpoint. */
export function Sidebar() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { user } = useAuth();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-surface-card lg:flex">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b px-5">
        <BrandMark size={32} />
        <span className="text-sm font-semibold">{APP_NAME}</span>
      </div>

      {/* Navigation */}
      <div className="px-5 pt-7 pb-3"><Link href="/#quick-entry" className={cn(buttonVariants(), "h-12 w-full")}><PlusIcon className="size-4" aria-hidden="true" /> บันทึกรายการ</Link></div>
      <nav className="flex-1 space-y-2 px-3 py-4" aria-label="เมนูหลัก">
        {NAV_ITEMS.filter(item => !item.secondary).map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-control-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-action-primary-subtle font-medium text-text-brand"
                  : "text-text-secondary hover:bg-interactive-selected hover:text-text-primary"
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Profile */}
      <div className="border-t p-3">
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
              {user ? "โปรไฟล์และตั้งค่า" : "ตั้งค่า · โหมดตัวอย่าง"}
            </span>
          </span>
        </Link>
      </div>
    </aside>
  );
}
