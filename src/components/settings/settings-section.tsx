import { useId } from "react";

import { cn } from "@/lib/utils";

/** One titled block inside the settings panel; blocks after the first get a divider. */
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
        "space-y-4 not-first:border-t not-first:pt-6",
        tone === "danger" && "rounded-container-sm border border-feedback-danger-border/40 p-4 not-first:border-t-destructive/40 not-first:pt-4",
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
      {children}
    </section>
  );
}
