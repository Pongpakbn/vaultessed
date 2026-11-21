"use client";
import { PlusIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/layout/brand-mark";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, MOBILE_TABS, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function Tab({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActivePath(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs transition-colors",
        active ? "font-semibold text-text-primary" : "text-text-secondary"
      )}
    >
      <item.icon className="size-5" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

export function MobileNavigation() {
  const pathname = usePathname();
  const { profile } = useFinance();
  const [left, right] = [MOBILE_TABS.slice(0, 2), MOBILE_TABS.slice(2)];
  return <>
    <header className="sticky top-0 z-40 flex min-h-14 items-center justify-between gap-3 border-b bg-surface-card px-4 lg:hidden">
      <Link href="/" aria-label={APP_NAME} className="flex min-h-11 items-center gap-2"><BrandMark size={28} /><span className="font-semibold">{APP_NAME}</span></Link>
      <Link href="/settings" aria-label="โปรไฟล์และตั้งค่า" className="flex size-10 items-center justify-center rounded-full bg-background-subtle text-sm font-medium text-text-secondary">{profile.displayName.trim().charAt(0) || "U"}</Link>
    </header>
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-surface-card lg:hidden" aria-label="เมนูหลักบนมือถือ" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid grid-cols-5 items-start">
        {left.map(item => <Tab key={item.href} item={item} pathname={pathname} />)}
        <div className="flex justify-center">
          <Link
            href="/#quick-entry"
            aria-label="เพิ่มรายการเอง"
            className="-mt-5 flex size-14 items-center justify-center rounded-container-md bg-action-primary-default text-action-primary-foreground shadow-lg"
          >
            <PlusIcon className="size-6" aria-hidden="true" />
          </Link>
        </div>
        {right.map(item => <Tab key={item.href} item={item} pathname={pathname} />)}
      </div>
    </nav>
  </>;
}
