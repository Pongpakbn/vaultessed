import { LoadingState } from "@pongpakbn/ui";

import { PageHeader } from "@/components/layout/page-header";
import { ListLoadingCard } from "@/components/shared/list-page";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type PageSkeletonLayout = "dashboard" | "list" | "cards" | "reports" | "table" | "form";

/** A neutral block the size of a card. Never use the inverse "hero" surface here: it is white in dark mode. */
function Block({ className }: { className: string }) {
  return <Skeleton className={cn("w-full", className)} />;
}

/**
 * A card-sized placeholder for one chart or list widget. The Reports page uses the same piece
 * while a month reloads, so the first load and a reload look alike.
 */
export function WidgetSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("h-full", className)}>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </CardContent>
    </Card>
  );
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
    // The real list page shows its filters while it loads, so only the rows are a skeleton there.
    return (
      <div className="space-y-4">
        <Block className="h-10" />
        <ListLoadingCard rows={6} />
      </div>
    );
  }
  if (layout === "reports") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Block className="h-24" />
          <Block className="h-24" />
          <Block className="h-24" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <WidgetSkeleton className="lg:col-span-8" />
          <WidgetSkeleton className="lg:col-span-4" />
        </div>
      </div>
    );
  }
  if (layout === "table") {
    // A summary row, then the table itself: a header row and body rows, as the real page draws them.
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Block className="h-24" />
          <Block className="h-24" />
          <Block className="h-24" />
        </div>
        <Card>
          <CardContent className="space-y-2">
            <Skeleton className="h-9 w-full" />
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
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
 * The route's loading.tsx and the page's own first-load state render this same piece.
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
