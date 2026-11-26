import type { ReactNode } from "react"
import { EmptyState as WdsEmptyState } from "@pongpakbn/ui"

/**
 * Adapter over @pongpakbn/ui's EmptyState, so every "nothing here yet" screen is the same
 * component. `variant` says why it is empty: "first-use" (nothing created yet, the default),
 * "no-results" (a search or filter matched nothing) or "cleared" (everything is done).
 * Without `icon`, the variant's own icon is used. Give `action` for the one thing to do next.
 * `illustration` (from @pongpakbn/illustrations) replaces the icon; use it only on page-level states
 * (default or lg size, filling a page or its main list), never inside a card section, dialog, chart or at sm.
 */
export function EmptyState({
  icon,
  illustration,
  title,
  description,
  variant = "first-use",
  size = "md",
  action,
  secondaryAction,
  className,
}: {
  icon?: ReactNode
  illustration?: ReactNode
  title: string
  description?: string
  variant?: "first-use" | "no-results" | "cleared"
  size?: "sm" | "md" | "lg"
  action?: ReactNode
  secondaryAction?: ReactNode
  className?: string
}) {
  return (
    <WdsEmptyState
      variant={variant}
      icon={icon}
      illustration={illustration}
      title={title}
      description={description}
      primaryAction={action}
      secondaryAction={secondaryAction}
      size={size}
      headingLevel={3}
      className={className}
    />
  )
}
