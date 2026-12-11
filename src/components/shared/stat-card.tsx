import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * The one summary-number card of the app (Overview, Bills, Reports): icon tile + label, value, optional hint.
 * Same anatomy everywhere so cards line up across pages; `tone="inverse"` is the single hero card of a view.
 * Surface = Card's radius and spacing (container-md, 20px); loading swaps text for skeletons in the same lines.
 */
export function StatCard({
  label,
  value,
  hint,
  icon,
  badge,
  tone = "default",
  loading = false,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  /** Small tag after the label, e.g. the "ตัวอย่าง" status badge. */
  badge?: ReactNode;
  tone?: "default" | "inverse";
  loading?: boolean;
  className?: string;
}) {
  const inverse = tone === "inverse";
  const skeleton = inverse ? "bg-text-inverse/20" : undefined;
  return (
    <div
      data-stat-card=""
      // inverse surface flips in dark mode; the marker keeps the hero card dark there (globals.css)
      data-hero-card={inverse ? "" : undefined}
      className={cn(
        "flex min-w-0 flex-col justify-between rounded-container-md border p-4 sm:p-5",
        inverse ? "border-transparent bg-surface-inverse text-text-inverse" : "bg-surface-card text-text-primary",
        className
      )}
    >
      <div>
      <p className={cn("flex flex-wrap items-center gap-2 text-sm", inverse ? "text-text-inverse/70" : "text-text-secondary")}>
        {icon ? (
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-container-sm [&_svg]:size-4",
              inverse ? "bg-text-inverse/10" : "bg-background-subtle text-text-primary"
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
        {label}
        {badge}
      </p>
      <div className="mt-2 break-words text-heading-md tabular-nums sm:text-heading-lg">
        {/* wds-allow: the skeleton is sized in em to match the line of text it stands in for */}
        {loading ? <Skeleton className={cn("inline-block h-[0.8em] w-32 align-middle", skeleton)} /> : value}
      </div>
      </div>
      {hint || loading ? (
        <div className={cn("mt-1 text-caption", inverse ? "text-text-inverse/70" : "text-text-secondary")}>
          {/* wds-allow: the skeleton is sized in em to match the line of text it stands in for */}
          {loading ? <Skeleton className={cn("inline-block h-[1em] w-40 align-middle", skeleton)} /> : hint}
        </div>
      ) : null}
    </div>
  );
}

const GRID_COLUMNS = {
  4: "grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4",
  3: "grid grid-cols-2 gap-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3 sm:gap-4 sm:[&>*:last-child:nth-child(odd)]:col-span-1",
  2: "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4",
} as const;

/**
 * The row of StatCards on every page. `columns` (default 3) picks the layout:
 * 3: from sm a 3-column grid; phones two columns, an odd last card spanning both, so every number is on screen
 *    while three cards still take two short rows, not three tall ones.
 * 4: two columns, four from xl; always even, so no orphan card.
 * 2: one column on phones, two from sm.
 */
export function StatGrid({ children, className, label, columns = 3 }: { children: ReactNode; className?: string; label?: string; columns?: 2 | 3 | 4 }) {
  return (
    <section aria-label={label} className={cn(GRID_COLUMNS[columns], className)}>
      {children}
    </section>
  );
}
