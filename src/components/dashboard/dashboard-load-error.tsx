"use client";
import { ErrorState } from "@pongpakbn/ui";
import { Card, CardContent } from "@/components/ui/card";

/** Same card and ErrorState as the list pages (ListErrorCard), so a failed load looks the same on every screen. */
export function DashboardLoadError({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return <Card>
    <CardContent>
      <ErrorState live title="Could not load the dashboard" description={error ?? "Please try again"} onRetry={onRetry} retryLabel="Try again" />
    </CardContent>
  </Card>;
}
