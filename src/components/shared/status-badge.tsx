import { type IconProps } from "@pongpakbn/icons";
import type { ComponentType } from "react";

import { Badge } from "@pongpakbn/ui";
import type { StatusTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

/**
 * The one status badge: the design system's tinted Badge with no border and no dot (the label carries the meaning;
 * tone is never colour alone because the text is always there). An optional icon leads the label. The borderless,
 * vivid-text look is the `[data-status-badge]` rule in globals.css: the app lint forbids restyling a Badge with
 * className, and the design system has no borderless variant yet.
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
    <Badge tone={tone} emphasis="subtle" data-status-badge="" className={cn("gap-1.5", className)}>
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </Badge>
  );
}
