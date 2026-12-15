import { ArrowRightIcon, ChevronDownIcon, ChevronUpIcon, type IconProps } from "@pongpakbn/icons"

import { cn } from "@/lib/utils"

// Directional icons the design system's set (@pongpakbn/icons) does not ship,
// drawn by turning its ArrowRight. If the set gains real ones, swap these out.
function rotated(angle: string) {
  return function RotatedArrow({ className, ...props }: IconProps) {
    return <ArrowRightIcon className={cn(angle, className)} {...props} />
  }
}

export const ArrowUpRightIcon = rotated("-rotate-45")
export const ArrowDownLeftIcon = rotated("rotate-[135deg]")
export const TrendingUpIcon = rotated("-rotate-45")
export const TrendingDownIcon = rotated("rotate-45")
export const ArrowUpIcon = rotated("-rotate-90")
export const ArrowDownIcon = rotated("rotate-90")

/** Two chevrons stacked: "this column can be sorted" (the set has no up-down icon). Sized like one icon via the className. */
export function ChevronsUpDownIcon({ className, ...props }: IconProps) {
  return (
    <span className={cn("inline-flex flex-col items-center justify-center", className)} aria-hidden="true">
      <ChevronUpIcon className="-mb-1 size-3" {...props} />
      <ChevronDownIcon className="-mt-1 size-3" {...props} />
    </span>
  )
}

/**
 * The "sidebar" toggle. The design system's icon set has none, so these are Lucide's PanelLeftClose (sidebar showing,
 * press to hide) and PanelLeftOpen (hidden, press to show), copied as path data (ISC licence) instead of adding the
 * lucide-react package for two icons. Keep the geometry as Lucide draws it so they stay interchangeable with it.
 */
export function SidebarPanelIcon({ open = false, size, className, ...props }: IconProps & { open?: boolean }) {
  const px = size === "sm" ? 16 : size === "lg" ? 24 : 20
  return (
    <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M9 3v18" />
      <path d={open ? "m16 15-3-3 3-3" : "m14 9 3 3-3 3"} />
    </svg>
  )
}
