import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Summary number at the top of a page: icon, label, value and an optional hint. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  loading = false,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  loading?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-container-md border bg-surface-card p-4", className)}>
      <p className="flex items-center gap-2 text-xs text-text-secondary">
        {icon ? (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-text-primary [&_svg]:size-4" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        {label}
      </p>
      {loading ? <Skeleton className="mt-3 h-7 w-24" /> : <p className="mt-2 break-words text-heading-sm tabular-nums">{value}</p>}
      {hint ? <p className="mt-1 text-xs text-text-secondary">{hint}</p> : null}
    </div>
  );
}

/** Responsive row of StatCards. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-3 sm:grid-cols-3", className)}>{children}</div>;
}
