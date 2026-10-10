"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wallet } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { usePendingCount } from "@/components/providers/pending-count-provider";
import { CountBadge } from "@/components/shared/status-badge";
import { APP_NAME, isActivePath, NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Desktop sidebar — hidden below the `lg` breakpoint. */
export function Sidebar() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { user } = useAuth();
  const { count: pendingCount } = usePendingCount();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-card lg:flex">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b px-5">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Wallet className="size-4" />
        </span>
        <span className="text-sm font-semibold">{APP_NAME}</span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="เมนูหลัก">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-primary-soft font-medium text-primary-dark"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <Icon className="size-4 shrink-0" />
              {item.label}
              {item.showsPendingCount && pendingCount ? (
                <CountBadge
                  tone="warning"
                  count={pendingCount}
                  label={`${pendingCount} รายการ`}
                  className="ml-auto"
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Profile */}
      <div className="border-t p-3">
        <Link
          href="/settings"
          className="flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-accent"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
            {profile.displayName.trim().charAt(0) || "U"}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">
              {profile.displayName}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {user ? user.email ?? "เข้าสู่ระบบแล้ว" : "โหมดทดลอง (Mock)"}
            </span>
          </span>
        </Link>
      </div>
    </aside>
  );
}
