import { Skeleton } from "@/components/ui/skeleton";

// The settings layout already draws the heading and category list; only the panel is loading.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลด" className="space-y-4">
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-56 w-full" />
    </div>
  );
}
