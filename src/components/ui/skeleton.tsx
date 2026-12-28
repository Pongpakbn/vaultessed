import { Skeleton as WdsSkeleton } from "@/ds/ui"

// Adapter over @/ds/ui's Skeleton: call sites size it with className.
function Skeleton({ className }: { className?: string }) {
  return <WdsSkeleton shape="rect" className={className} />
}

export { Skeleton }
