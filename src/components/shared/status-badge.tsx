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
