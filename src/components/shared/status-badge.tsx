import { type IconProps } from "@pongpakbn/icons";
import type { ComponentType } from "react";

import { Badge } from "@pongpakbn/ui";
import type { StatusTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

/**
 * The one status badge: the design system's tinted Badge with no border and no dot (the label carries the meaning;
 * tone is never colour alone because the text is always there). An optional icon leads the label.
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
    <Badge tone={tone} emphasis="tint" className={cn("gap-1.5", className)}>
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </Badge>
  );
}
