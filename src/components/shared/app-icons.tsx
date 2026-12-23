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

// Account-type icons the design system's set does not ship (it only has CardsIcon). Plain 24px stroke icons that follow
// currentColor, like the DS ones. Swap for the DS icons if it gains bank / wallet / cash.
function stroked(paths: string[]) {
  return function StrokedIcon({ className }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn("size-5", className)}>
        {paths.map(d => <path key={d} d={d} />)}
      </svg>
    )
  }
}

export const BankIcon = stroked(["M3 10 12 4l9 6", "M5 10v8M9.5 10v8M14.5 10v8M19 10v8", "M3 20h18"])
export const WalletIcon = stroked(["M4 7a2 2 0 0 1 2-2h11v4", "M4 7v10a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2Z", "M16 14.5h.01"])
export const CashIcon = stroked(["M3 7h18v10H3Z", "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z", "M6 10v.01M18 14v.01"])
