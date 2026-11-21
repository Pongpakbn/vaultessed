"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RECORD_LINKS, isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Expense / income switch, passed to PageHeader `tabs` on the "รายการ" pages. */
export function SectionNavigation() {
  const pathname = usePathname();
  if (!isActivePath(pathname, "/expenses")) return null;
  return <nav aria-label="หมวดรายการ" className="inline-flex gap-1 rounded-container-sm bg-background-subtle p-1">{RECORD_LINKS.map(item => {
    const active = pathname === item.href;
    return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("inline-flex min-h-10 items-center gap-2 rounded-control-md px-4 py-2 text-sm transition-colors", active ? "bg-surface-card font-medium text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary")}><item.icon className="size-4 shrink-0" aria-hidden="true" />{item.label}</Link>;
  })}</nav>;
}
