import { type IconProps } from "@pongpakbn/icons";
import type { ComponentType } from "react";

import { Badge } from "@pongpakbn/ui";
import type { StatusTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<StatusTone, { mark: string }> = {
  success: { mark: "bg-feedback-success-solid" },
  warning: { mark: "bg-feedback-warning-solid" },
  danger: { mark: "bg-feedback-danger-solid" },
  info: { mark: "bg-feedback-info-solid" },
  neutral: { mark: "bg-text-muted" },
};

/**
 * The one status badge: the design system's tinted Badge (tone background, matching 1px border and text, the
 * square-rounded badge radius), with a leading dot (or icon) so the label never relies on color alone.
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
    <Badge tone={tone} emphasis="subtle" className={cn("gap-1.5", className)}>
      {Icon ? (
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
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
