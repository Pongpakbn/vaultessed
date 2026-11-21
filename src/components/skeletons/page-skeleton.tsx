import { LoadingState } from "@pongpakbn/ui";

import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type PageSkeletonLayout = "dashboard" | "list" | "cards" | "form";

/** A neutral block the size of a card. Never use the inverse "hero" surface here: it is white in dark mode. */
function Block({ className }: { className: string }) {
  return <Skeleton className={cn("w-full", className)} />;
}

function Body({ layout }: { layout: PageSkeletonLayout }) {
  if (layout === "dashboard") {
    return (
      <div className="space-y-6">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Block className="h-32" />
          <div className="grid grid-cols-2 gap-4">
            <Block className="h-24" />
            <Block className="h-24" />
          </div>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <Block className="h-14" />
            <Block className="h-24" />
            <Block className="h-48" />
          </div>
          <Block className="h-72" />
        </div>
      </div>
    );
  }
  if (layout === "list") {
    return (
      <div className="space-y-4">
        <Block className="h-10" />
        <div className="space-y-2 rounded-container-md border p-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Block key={index} className="h-10" />
          ))}
        </div>
      </div>
    );
  }
  if (layout === "cards") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Block className="h-24" />
          <Block className="h-24" />
          <Block className="h-24" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Block className="h-56" />
          <Block className="h-56" />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Block className="h-40" />
      <Block className="h-56" />
    </div>
  );
}

/**
 * Loading placeholder shaped like the page it stands in for, so the page does not
 * jump when the real content arrives. Pass `title` (and `description`) when the page
 * heading is fixed text: it is then drawn for real and only the data area is a skeleton.
 */
export function PageSkeleton({
  layout,
  title,
  description,
}: {
  layout: PageSkeletonLayout;
  title?: string;
  description?: string;
}) {
  return (
    <LoadingState label="กำลังโหลด…" delayMs={0}>
      <div aria-hidden="true">
        {title ? (
          <PageHeader title={title} description={description} />
        ) : (
          <div className="mb-6 space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        )}
        <Body layout={layout} />
      </div>
    </LoadingState>
  );
}
