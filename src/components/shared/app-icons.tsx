import { ArrowRightIcon, type IconProps } from "@pongpakbn/icons"

import { cn } from "@/lib/utils"

// Diagonal and trend arrows the design system's set (@pongpakbn/icons) does not ship,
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
