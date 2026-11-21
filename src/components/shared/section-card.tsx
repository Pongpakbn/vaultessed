import { ArrowRightIcon } from "@pongpakbn/icons";
import Link from "next/link";

import { cn } from "@/lib/utils";

/** The "ดูทั้งหมด →" link of a section, always top-right of its card. */
export function SectionLink({ href, children = "ดูทั้งหมด", label }: { href: string; children?: React.ReactNode; label?: string }) {
  return (
    <Link href={href} aria-label={label} className="inline-flex min-h-10 shrink-0 items-center gap-1 text-sm text-text-link hover:underline">
      {children}
      <ArrowRightIcon className="size-3.5" aria-hidden="true" />
    </Link>
  );
}

/**
 * A titled card section: title and optional description on the left, one action (usually a
 * SectionLink) on the right, then the content. One shape for every dashboard-style panel so
 * the "ดูทั้งหมด" link never moves between cards.
 */
export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  titleId,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  titleId?: string;
}) {
  return (
    <section aria-labelledby={titleId} className={cn("rounded-container-md border bg-surface-card p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-heading-sm">{title}</h2>
          {description ? <p className="mt-1 text-xs text-text-secondary">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
