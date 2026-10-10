import type { LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { StatusTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<StatusTone, { badge: string; mark: string }> = {
  success: { badge: "bg-success-soft text-success-strong", mark: "bg-success" },
  warning: { badge: "bg-warning-soft text-warning-strong", mark: "bg-warning" },
  danger: { badge: "bg-danger-soft text-danger-strong", mark: "bg-danger" },
  info: { badge: "bg-info-soft text-info-strong", mark: "bg-info" },
  neutral: { badge: "bg-background text-muted-foreground", mark: "bg-current" },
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
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-label-xs tabular-nums ring-1 ring-current/20 ring-inset",
        TONE_CLASS[tone].badge,
        className
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * The one status pill: soft tint, strong text, a hairline in the text
 * color, and a leading dot (or icon) so the label never relies on
 * color alone.
 */
export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: StatusTone;
  icon?: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Badge
      className={cn(
        "h-6 gap-1.5 px-2.5 ring-1 ring-current/20 ring-inset",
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
