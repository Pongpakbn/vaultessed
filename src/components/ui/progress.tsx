"use client"

import { Progress as WdsProgress } from "@pongpakbn/ui"

// Adapter over @pongpakbn/ui's Progress, which requires a name for the bar:
// call sites pass it as aria-label.
function Progress({
  value,
  "aria-label": label,
  className,
}: {
  value?: number | null
  "aria-label"?: string
  className?: string
}) {
  return (
    <WdsProgress
      value={value ?? undefined}
      label={label ?? ""}
      labelHidden
      size="sm"
      className={className}
    />
  )
}

export { Progress }
