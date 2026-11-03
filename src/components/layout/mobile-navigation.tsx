"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, PiggyBank, Plus } from "lucide-react";

import { BrandMark } from "@/components/layout/brand-mark";
import { useFinance } from "@/components/providers/finance-provider";
import { usePendingCount } from "@/components/providers/pending-count-provider";
import { CountBadge } from "@/components/shared/status-badge";
import {
  APP_NAME,
  isActivePath,
  NAV_ITEMS,
  PENDING_HREF,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Mobile chrome — a top header plus a fixed bottom navigation bar.
 * Hidden from the `lg` breakpoint up, where the Sidebar takes over.
 *
 * The bar carries four destinations and a floating "+" in its center:
 * the one place a mobile thumb rests, spent on the most common action,
 * recording an expense (/expenses?add=1 opens the form directly). The
 * header holds the review inbox with its pending count, and settings
 * behind the avatar.
 */
export function MobileNavigation() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const { count: pendingCount } = usePendingCount();
  const inboxActive = isActivePath(pathname, PENDING_HREF);

  const items = NAV_ITEMS.filter((item) => item.mobileTab);
  const left = items.slice(0, 2);
  const right = items.slice(2, 4);

  return (
    <>
      {/* Header */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur lg:hidden">
        <Link href="/" aria-label={APP_NAME} className="flex items-center gap-2.5">
          <BrandMark size={32} />
          <span className="hidden text-sm font-semibold sm:inline">{APP_NAME}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/budgets"
            aria-current={isActivePath(pathname, "/budgets") ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs",
              isActivePath(pathname, "/budgets")
                ? "bg-primary-soft text-brand-strong"
                : "text-muted-foreground hover:bg-accent"
            )}
          >
            <PiggyBank className="size-5" aria-hidden="true" />
            งบประมาณ
          </Link>
          <Link
            href={PENDING_HREF}
            prefetch
            aria-label={
              pendingCount
                ? `รอตรวจสอบ ${pendingCount} รายการ`
                : "รายการรอตรวจสอบ"
            }
            aria-current={inboxActive ? "page" : undefined}
            className={cn(
              "relative flex size-11 items-center justify-center rounded-full transition-colors",
              inboxActive
                ? "bg-primary-soft text-brand-strong"
                : "text-muted-foreground hover:bg-accent"
            )}
          >
            <Inbox className="size-5" />
            {pendingCount ? (
              <CountBadge
                tone="warning"
                count={pendingCount}
                className="absolute -top-1 -right-1"
              />
            ) : null}
          </Link>
          <Link
            href="/settings"
            aria-label="ตั้งค่าโปรไฟล์"
            className="flex size-11 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground"
          >
            {profile.displayName.trim().charAt(0) || "U"}
          </Link>
        </div>
      </header>

      {/* Bottom navigation with a floating quick-add */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur lg:hidden"
        aria-label="เมนูหลักบนมือถือ"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="relative grid grid-cols-5">
          {left.map((item) => (
            <NavItem key={item.href} item={item} pathname={pathname} />
          ))}

          <Link
            href="/expenses?add=1"
            aria-label="เพิ่มรายจ่าย"
            className="flex flex-col items-center pb-2"
          >
            <span className="-mt-5 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95">
              <Plus className="size-6" />
            </span>
          </Link>

          {right.map((item) => (
            <NavItem key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
      </nav>
    </>
  );
}

function NavItem({
  item,
  pathname,
}: {
  item: (typeof NAV_ITEMS)[number];
  pathname: string;
}) {
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      prefetch
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center gap-1 py-2 text-xs whitespace-nowrap transition-colors",
        active ? "text-link" : "text-muted-foreground"
      )}
    >
      <Icon className="size-5" />
      {item.label}
    </Link>
  );
}
