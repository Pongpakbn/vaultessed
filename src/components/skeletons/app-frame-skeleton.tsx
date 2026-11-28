import { SidebarFrame, SidebarInset } from "@pongpakbn/ui";

import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The app frame (sidebar or mobile header, plus a page-shaped body) drawn with no data and no
 * hooks, for the moment before sign-in state is known. Same footprint as AppShell, so the real
 * shell replaces it without the page jumping.
 */
export function AppFrameSkeleton() {
  return (
    <SidebarFrame variant="inset" scroll="panel" className="relative isolate">
      <aside aria-hidden="true" className="sticky top-0 hidden h-svh w-(--wds-nav-sidebar-width) shrink-0 flex-col gap-3 p-5 lg:flex">
        <Skeleton className="mb-4 h-8 w-36" />
        <Skeleton className="h-11 w-full" />
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </aside>
      <SidebarInset>
      <div aria-hidden="true" className="sticky top-0 flex h-16 shrink-0 items-center gap-3 border-b bg-background-canvas px-3 md:px-4">
        <Skeleton className="size-10" />
        <Skeleton className="h-6 w-32" />
      </div>
      <main>
        <div className="mx-auto w-full max-w-page px-4 pt-6 pb-24 md:px-6 lg:px-8 lg:pt-8 lg:pb-12 2xl:px-10">
          <PageSkeleton layout="dashboard" />
        </div>
      </main>
      </SidebarInset>
    </SidebarFrame>
  );
}
