"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RECORD_LINKS, PLAN_LINKS, isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function SectionNavigation() {
  const pathname = usePathname();
  const records = isActivePath(pathname, "/expenses");
  const plans = isActivePath(pathname, "/plans");
  if (!records && !plans) return null;
  return <nav aria-label={records ? "หมวดรายการ" : "หมวดแผนการเงิน"} className="mb-7 grid grid-cols-2 gap-2 border-b pb-4 sm:flex sm:flex-wrap">{(records ? RECORD_LINKS : PLAN_LINKS).map(item => {
    const active = pathname === item.href;
    return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("inline-flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors", active ? "bg-primary-soft font-medium text-brand-strong" : "text-muted-foreground hover:bg-muted")}><item.icon className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />{item.label}</Link>;
  })}</nav>;
}
