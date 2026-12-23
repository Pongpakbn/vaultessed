"use client";

// Shared scaffolding for the list screens (expenses, incomes, bills,
// budgets). Each screen used to carry its own copy of these cards,
// skeletons and helpers — byte-identical except for one string — so a
// visual tweak had to be made four times. One home now.


import { Alert, ErrorState } from "@pongpakbn/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMonthLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Short unique id for rows added in mock mode. */
export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** The "sample data" banner shown while on the mock source. */
export function DemoBanner({
  message,
  onSwitchToReal,
  className,
}: {
  message: React.ReactNode;
  className?: string;
  /** Omit when real mode is impossible (no Supabase credentials). */
  onSwitchToReal?: () => void;
}) {
  return (
    <Alert
      tone="warning"
      role="status"
      className={cn("mb-4", className)}
      title={<><span className="font-medium">Demo mode</span> — {message}</>}
      action={onSwitchToReal ? <Button variant="outline" size="sm" onClick={onSwitchToReal}>Connect to a real database</Button> : undefined}
    />
  );
}

/**
 * Row skeletons shown while a list loads, for a list inside a card or popover that is already on screen.
 * Every list shows these until its answer is in; an empty state is only for an answer that really is empty.
 */
export function ListLoadingRows({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  );
}

/** The same row skeletons as a card of their own, for a page's main list. */
export function ListLoadingCard({ rows = 6 }: { rows?: number }) {
  return (
    <Card>
      <CardContent>
        <ListLoadingRows rows={rows} />
      </CardContent>
    </Card>
  );
}

/** Why a list opened on another month than the current one (see useNewestMonth). `month` is "YYYY-MM-01" or "all". */
export function NewestMonthNote({ month }: { month: string }) {
  return (
    <p role="status" className="mb-3 text-sm text-text-secondary">
      Nothing recorded this month yet, so this opened on {month === "all" ? "All months" : formatMonthLabel(month.slice(0, 7))}, the latest month with entries. Use the filter to choose another month
    </p>
  );
}

/** Load-failure card: empty state + retry (+ dev-only mock escape). */
export function ListErrorCard({
  title,
  description,
  onRetry,
  onUseMock,
}: {
  title: string;
  /** Load-error message from the source hook, null while unset. */
  description?: string | null;
  onRetry: () => void;
  /** Dev-only fallback; omit in production builds. */
  onUseMock?: () => void;
}) {
  return (
    <Card>
      <CardContent>
        <ErrorState
          live
          title={title}
          description={description ?? "Please try again"}
          onRetry={onRetry}
          retryLabel="Try again"
          secondaryAction={
            onUseMock ? (
              <Button variant="ghost" onClick={onUseMock}>
                Use sample data (development only)
              </Button>
            ) : undefined
          }
        />
      </CardContent>
    </Card>
  );
}
