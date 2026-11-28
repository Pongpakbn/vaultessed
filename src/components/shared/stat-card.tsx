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
        "min-w-0 rounded-container-md border p-5",
        inverse ? "border-transparent bg-surface-inverse text-text-inverse" : "bg-surface-card text-text-primary",
        className
      )}
    >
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
      <div className="mt-2 break-words text-heading-md tabular-nums">
        {loading ? <Skeleton className={cn("inline-block h-[0.8em] w-32 align-middle", skeleton)} /> : value}
      </div>
      {hint || loading ? (
        <div className={cn("mt-1 text-xs", inverse ? "text-text-inverse/70" : "text-text-secondary")}>
          {loading ? <Skeleton className={cn("inline-block h-[1em] w-40 align-middle", skeleton)} /> : hint}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The row of StatCards on every page. From sm: a 3-column grid. Phones: one row that scrolls sideways
 * with the next card peeking, so three stacked cards no longer push the page's content below the fold.
 */
export function StatGrid({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section
      aria-label={label}
      className={cn(
        "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&>*]:w-[16rem] [&>*]:shrink-0 [&>*]:snap-start",
        "sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 sm:[&>*]:w-auto",
        className
      )}
    >
      {children}
    </section>
  );
}
