"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RECORD_LINKS, isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Expense / income switch, passed to PageHeader `tabs` on the "รายการ" pages. These are links between
 * two pages, so not a SegmentedControl, but they copy its `solid` classes so every switch looks the same.
 */
export function SectionNavigation() {
  const pathname = usePathname();
  if (!isActivePath(pathname, "/expenses")) return null;
  return <nav aria-label="หมวดรายการ" className="inline-flex items-center gap-inline-xs rounded-control-md border border-border-subtle bg-surface-card p-inline-xs">{RECORD_LINKS.map(item => {
    const active = pathname === item.href;
    return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("wds-focus-ring inline-flex h-control-md items-center gap-inline-xs whitespace-nowrap rounded-control-sm px-inline-lg text-label-md transition-colors duration-fast ease-standard", active ? "bg-action-primary-default text-action-primary-foreground" : "text-text-secondary hover:text-text-primary")}><item.icon className="size-4 shrink-0" aria-hidden="true" />{item.label}</Link>;
  })}</nav>;
}
