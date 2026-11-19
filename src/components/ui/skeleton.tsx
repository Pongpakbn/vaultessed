import { Skeleton as WdsSkeleton } from "@pongpakbn/ui"

// Adapter over @pongpakbn/ui's Skeleton: call sites size it with className.
function Skeleton({ className }: { className?: string }) {
  return <WdsSkeleton shape="rect" className={className} />
}

export { Skeleton }
