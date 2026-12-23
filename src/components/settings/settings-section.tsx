import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * One titled block inside the settings panel; blocks after the first get a divider. From xl it is a setting row:
 * title and description on the left, controls on the right at a readable width, so wide screens do not stretch
 * every input across the panel.
 */
export function SettingsSection({
  title,
  description,
  tone = "default",
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  tone?: "default" | "danger";
  className?: string;
  children: React.ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "grid gap-4 not-first:border-t not-first:pt-6 xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:gap-8",
        tone === "danger" && "rounded-container-sm border border-feedback-danger-border p-4 not-first:border-t-feedback-danger-border not-first:pt-4",
        className
      )}
    >
      <div>
        <h3
          id={titleId}
          className={cn("flex items-center gap-2 text-label-md", tone === "danger" && "text-feedback-danger-foreground")}
        >
          {title}
        </h3>
        {description ? (
          <p className="mt-1 text-sm text-text-secondary">{description}</p>
        ) : null}
      </div>
      <div className="min-w-0 max-w-2xl space-y-4">{children}</div>
    </section>
  );
}
