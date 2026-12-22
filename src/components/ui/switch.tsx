"use client"

import { Switch as WdsSwitch } from "@pongpakbn/ui"

import { cn } from "@/lib/utils"

// Adapter over @pongpakbn/ui's Switch, which wants a label: call sites already
// show their own visible text beside the switch, so the aria-label is used as
// a screen-reader-only label here.
type SwitchProps = {
  id?: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  name?: string
  className?: string
  "aria-label"?: string
  /** Accepted for compatibility; the design system has one size. */
  size?: "sm" | "default"
}

function Switch({ "aria-label": ariaLabel, size, className, ...props }: SwitchProps) {
  void size
  // gap-0: the design system leaves a gap beside its label. Ours is hidden, so the gap pushed the switch out of line
  // with the fields above it.
  // items-center: on touch screens the row is 44px tall and the switch stuck to its top, above the text beside it.
  return <WdsSwitch label={<span className="sr-only">{ariaLabel ?? ""}</span>} {...props} className={cn("items-center gap-0", className)} />
}

export { Switch }
