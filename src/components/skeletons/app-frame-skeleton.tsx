import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The app frame (sidebar or mobile header, plus a page-shaped body) drawn with no data and no
 * hooks, for the moment before sign-in state is known. Same footprint as AppShell, so the real
 * shell replaces it without the page jumping.
 */
export function AppFrameSkeleton() {
  return (
    <div className="relative isolate min-h-svh bg-background-canvas">
      <aside aria-hidden="true" className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col gap-3 border-r bg-surface-card p-5 lg:flex">
        <Skeleton className="mb-4 h-8 w-36" />
        <Skeleton className="h-11 w-full" />
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </aside>
      <div aria-hidden="true" className="flex h-14 items-center border-b bg-surface-card px-4 lg:hidden">
        <Skeleton className="h-7 w-32" />
      </div>
      <main className="lg:pl-60">
        <div className="mx-auto w-full max-w-page px-4 pt-6 pb-24 md:px-6 lg:px-8 lg:pt-8 lg:pb-12">
          <PageSkeleton layout="dashboard" />
        </div>
      </main>
    </div>
  );
}
