import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

/**
 * The card every list page puts its table in: a header (icon, bold title, then the muted summary on the same line), the
 * rows, then the pager.
 */
export function DataTableCard({
  title,
  icon,
  summary,
  children,
}: {
  title: string;
  icon: ReactNode;
  summary: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b px-4 py-3.5">
        <span aria-hidden="true" className="flex shrink-0 text-text-secondary [&_svg]:size-5">{icon}</span>
        <h2 data-list-heading className="text-base font-semibold text-text-primary">{title}</h2>
        <p className="min-w-0 text-sm text-text-secondary">{summary}</p>
      </div>
      {children}
    </Card>
  );
}
