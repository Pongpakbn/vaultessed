"use client";
import type { IconProps } from "@pongpakbn/icons";
import { SegmentedNav } from "@pongpakbn/ui";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { LockedLink } from "@/components/layout/navigation-lock";
import { SlidingPill } from "@/components/shared/sliding-pill";
import { RECORD_LINKS, isActivePath } from "@/lib/navigation";

type SectionLink = { href: string; label: string; icon?: ComponentType<IconProps> };

/**
 * Sub-section switch, passed to PageHeader `tabs`. By default the expense / income switch of the "Transactions" pages;
 * pass `links` for another section. They are separate pages, so this is the design system's
 * SegmentedNav (links, aria-current) in the same subtle look and sliding pill as the app's SegmentedControl.
 */
export function SectionNavigation({ links = RECORD_LINKS, label = "Transaction sections" }: { links?: SectionLink[]; label?: string }) {
  const pathname = usePathname();
  if (links === RECORD_LINKS && !isActivePath(pathname, "/expenses")) return null;
  return (
    // Four tabs are wider than a phone: scroll the switch sideways instead of widening the whole page.
    <div className="max-w-full overflow-x-auto overscroll-x-contain">
    <SlidingPill groupKey={label}>
    <SegmentedNav
      aria-label={label}
      variant="subtle"
      linkAs={LockedLink}
      items={links.map(item => ({
        href: item.href,
        label: item.label,
        icon: item.icon ? <item.icon className="size-4 shrink-0" aria-hidden="true" /> : undefined,
        current: pathname === item.href || pathname.startsWith(`${item.href}/`),
      }))}
    />
    </SlidingPill>
    </div>
  );
}
