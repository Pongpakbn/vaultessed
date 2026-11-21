import { ChevronRightIcon } from "@pongpakbn/icons";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { MORE_ITEMS, SETTINGS_NAV_ITEM } from "@/lib/navigation";

export const metadata: Metadata = { title: "เพิ่มเติม" };

/** Mobile hub for everything that is not a bottom tab. */
export default function MorePage() {
  const Settings = SETTINGS_NAV_ITEM.icon;
  return (
    <div>
      <PageHeader title="เพิ่มเติม" description="งบ รายงาน แผน และข้อมูลบัญชี" />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {MORE_ITEMS.map(item => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex h-full min-h-32 flex-col gap-3 rounded-container-md border bg-surface-card p-4 transition-colors hover:bg-interactive-selected"
            >
              <span className="flex size-9 items-center justify-center rounded-container-sm bg-background-subtle text-text-primary">
                <item.icon className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-medium">{item.label}</span>
                <span className="mt-0.5 block text-xs text-text-secondary">{item.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={SETTINGS_NAV_ITEM.href}
        className="mt-6 flex min-h-16 items-center gap-3 rounded-container-md border bg-surface-card p-4 transition-colors hover:bg-interactive-selected"
      >
        <span className="flex size-9 items-center justify-center rounded-container-sm bg-background-subtle">
          <Settings className="size-5" aria-hidden="true" />
        </span>
        <span className="flex-1">
          <span className="block font-medium">{SETTINGS_NAV_ITEM.label}</span>
          <span className="block text-xs text-text-secondary">{SETTINGS_NAV_ITEM.description}</span>
        </span>
        <ChevronRightIcon className="size-4 text-text-secondary" aria-hidden="true" />
      </Link>
      <div className="mt-3 flex items-center justify-between gap-4 rounded-container-md border bg-surface-card p-4">
        <span className="font-medium">ธีม</span>
        <ThemeToggle size="md" className="max-w-56" />
      </div>
    </div>
  );
}
