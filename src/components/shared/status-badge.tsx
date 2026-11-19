import { type IconProps } from "@pongpakbn/icons";
import type { ComponentType } from "react";

import { Badge } from "@/components/ui/badge";
import type { StatusTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<StatusTone, { badge: string; mark: string }> = {
  success: { badge: "bg-feedback-success-background text-feedback-success-foreground", mark: "bg-feedback-success-solid" },
  warning: { badge: "bg-feedback-warning-background text-feedback-warning-foreground", mark: "bg-feedback-warning-solid" },
  danger: { badge: "bg-feedback-danger-background text-feedback-danger-foreground", mark: "bg-feedback-danger-solid" },
  info: { badge: "bg-feedback-info-background text-feedback-info-foreground", mark: "bg-feedback-info-solid" },
  neutral: { badge: "bg-background-subtle text-text-secondary", mark: "bg-current" },
};

/** A count in a tone, e.g. the pending number beside a nav label. The
 *  label next to it carries the meaning, so it has no dot. */
export function CountBadge({
  tone,
  count,
  label,
  className,
}: {
  tone: StatusTone;
  count: number;
  /** Spoken instead of the bare number, e.g. "3 รายการรอตรวจสอบ".
   *  Omit it when the surrounding control already says the count. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-control-md px-1.5 text-label-sm tabular-nums",
        TONE_CLASS[tone].badge,
        className
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * The one status badge: soft tint, strong text, no outline, and a
 * leading dot (or icon) so the label never relies on color alone.
 */
export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: StatusTone;
  icon?: ComponentType<IconProps>;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Badge
      className={cn(
        "h-7 gap-1.5 px-3",
        TONE_CLASS[tone].badge,
        className
      )}
    >
      {Icon ? (
        <Icon aria-hidden="true" />
      ) : (
        <span
          aria-hidden="true"
          className={cn("size-1.5 shrink-0 rounded-full", TONE_CLASS[tone].mark)}
        />
      )}
      {children}
    </Badge>
  );
}
