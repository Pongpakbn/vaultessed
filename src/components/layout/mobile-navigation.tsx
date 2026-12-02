"use client";
import { PlusIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, MOBILE_TABS, type NavItem } from "@/lib/navigation";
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

/** The add button stays on the page you are on where that page has its own add form; elsewhere it opens quick entry. */
function addHref(pathname: string) {
  if (pathname === "/expenses" || pathname === "/incomes") return `${pathname}?add=1`;
  return "/#quick-entry";
}

export function MobileNavigation() {
  const pathname = usePathname();
  const [left, right] = [MOBILE_TABS.slice(0, 2), MOBILE_TABS.slice(2)];
  return <>
    <nav className="fixed inset-x-0 bottom-0 z-sticky border-t bg-surface-card lg:hidden" aria-label="เมนูหลักบนมือถือ" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid grid-cols-5 items-start">
        {left.map(item => <Tab key={item.href} item={item} pathname={pathname} />)}
        <div className="flex justify-center">
          <Link
            href={addHref(pathname)}
            aria-label={pathname === "/incomes" ? "เพิ่มรายรับ" : pathname === "/expenses" ? "เพิ่มรายจ่าย" : "เพิ่มรายการ"}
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
