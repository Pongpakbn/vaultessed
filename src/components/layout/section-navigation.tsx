"use client";
import { SegmentedNav } from "@pongpakbn/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RECORD_LINKS, isActivePath } from "@/lib/navigation";

/**
 * Expense / income switch, passed to PageHeader `tabs` on the "รายการ" pages. They are two pages, so this is the
 * design system's SegmentedNav (links, aria-current) in the same solid look as the app's SegmentedControl.
 */
export function SectionNavigation() {
  const pathname = usePathname();
  if (!isActivePath(pathname, "/expenses")) return null;
  return (
    <SegmentedNav
      aria-label="หมวดรายการ"
      variant="solid"
      linkAs={Link}
      items={RECORD_LINKS.map(item => ({
        href: item.href,
        label: item.label,
        icon: <item.icon className="size-4 shrink-0" aria-hidden="true" />,
        current: pathname === item.href,
      }))}
    />
  );
}
