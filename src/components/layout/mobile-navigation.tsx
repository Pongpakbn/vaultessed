"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { useFinance } from "@/components/providers/finance-provider";
import { APP_NAME, isActivePath, NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function MobileNavigation() {
  const pathname = usePathname();
  const { profile } = useFinance();
  return <>
    <header className="sticky top-0 z-40 flex min-h-16 items-center justify-between gap-3 border-b bg-card px-4 lg:hidden">
      <Link href="/" aria-label={APP_NAME} className="flex min-h-11 items-center gap-2"><BrandMark size={28} /><span className="font-semibold">{APP_NAME}</span></Link>
      <div className="flex items-center gap-2">{pathname !== "/" ? <Link href="/#quick-entry" aria-label="บันทึกรายการ" className="flex size-11 items-center justify-center rounded-md bg-primary text-primary-foreground"><Plus className="size-5" aria-hidden="true" /></Link> : null}<Link href="/settings" aria-label="โปรไฟล์และตั้งค่า" className="flex size-11 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">{profile.displayName.trim().charAt(0) || "U"}</Link></div>
    </header>
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card lg:hidden" aria-label="เมนูหลักบนมือถือ" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid grid-cols-4">{NAV_ITEMS.filter(item => item.mobileTab).map(item => {
        const active = isActivePath(pathname, item.href);
        return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs transition-colors", active ? "font-medium text-link" : "text-muted-foreground")}><item.icon className="size-5" aria-hidden="true" />{item.label}</Link>;
      })}</div>
    </nav>
  </>;
}
