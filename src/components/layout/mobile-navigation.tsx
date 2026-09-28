"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wallet } from "lucide-react";

import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Mobile chrome — a top header plus a fixed bottom navigation bar.
 * Hidden from the `lg` breakpoint up, where the Sidebar takes over.
 */
export function MobileNavigation() {
  const pathname = usePathname();
  const { profile } = useFinance();

  return (
    <>
      {/* Header */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wallet className="size-4" />
          </span>
          <span className="text-sm font-semibold">{APP_NAME}</span>
        </Link>
        <Link
          href="/settings"
          aria-label="ตั้งค่าโปรไฟล์"
          className="flex size-9 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground"
        >
          {profile.displayName.trim().charAt(0) || "U"}
        </Link>
      </header>

      {/* Bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur lg:hidden"
        aria-label="เมนูหลักบนมือถือ"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2 text-[10px] whitespace-nowrap transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="size-5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
