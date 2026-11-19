"use client"

import { Switch as WdsSwitch } from "@pongpakbn/ui"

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

function Switch({ "aria-label": ariaLabel, size, ...props }: SwitchProps) {
  void size
  return <WdsSwitch label={<span className="sr-only">{ariaLabel ?? ""}</span>} {...props} />
}

export { Switch }
