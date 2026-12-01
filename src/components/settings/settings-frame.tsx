"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SETTINGS_SECTIONS } from "@/components/settings/settings-sections";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Master-detail frame for /settings/*: the category list (a vertical
 * menu from lg, a scrolling tab strip below it) and one panel holding
 * the current category.
 */
export function SettingsFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = SETTINGS_SECTIONS.find((section) => section.href === pathname);
  const activeLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const link = activeLink.current;
    const strip = link?.parentElement;
    if (link && strip && strip.scrollWidth > strip.clientWidth) {
      link.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }, [pathname]);

  return (
    <div className="grid w-full grid-cols-1 items-start gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <Card className="gap-0 px-2 py-2 lg:sticky lg:top-[calc(var(--wds-sidebar-inset-header-height)+1.5rem)]">
        <nav
          aria-label="หมวดการตั้งค่า"
          className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col lg:overflow-visible"
        >
          {SETTINGS_SECTIONS.map((section) => {
            const active = section.href === pathname;
            const Icon = section.icon;
            return (
              <Link
                key={section.href}
                ref={active ? activeLink : undefined}
                href={section.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-3 rounded-control-md px-3 py-2 text-sm whitespace-nowrap transition-colors",
                  active
                    ? "bg-action-primary-subtle font-medium text-text-brand"
                    : "text-text-secondary hover:bg-interactive-selected hover:text-text-primary"
                )}
              >
                <Icon className="size-4 shrink-0" />
                {section.label}
              </Link>
            );
          })}
        </nav>
      </Card>

      <Card
        role={current ? "region" : undefined}
        aria-labelledby={current ? "settings-panel-title" : undefined}
        className="lg:[--card-spacing:--spacing(6)]"
      >
        {current ? (
          <CardHeader className="border-b">
            <h2 id="settings-panel-title" className="font-heading text-heading-sm">
              {current.label}
            </h2>
            <CardDescription>{current.description}</CardDescription>
          </CardHeader>
        ) : null}
        <CardContent className="space-y-6">{children}</CardContent>
      </Card>
    </div>
  );
}
