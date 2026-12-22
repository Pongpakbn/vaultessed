"use client";
import { Alert, Disclosure, ErrorState } from "@pongpakbn/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { SavedEntry } from "@/lib/entry-drafts";

export function DashboardLoadError({ saved, error, onRetry }: { saved?: SavedEntry | null; error: string | null; onRetry: () => void }) {
  // Same card and ErrorState as the list pages (ListErrorCard), so a failed load looks the same on every screen.
  if (!saved) return <Card>
    <CardContent>
      <ErrorState live title="Could not load the dashboard" description={error ?? "Please try again"} onRetry={onRetry} retryLabel="Try again" />
    </CardContent>
  </Card>;
  return <Alert role="alert" tone="warning" title={`${saved.kind === "expense" ? "Expense" : "Income"} of ${formatCurrency(saved.amount)} saved`} action={<Button variant="outline" onClick={onRetry}>Refresh data</Button>}>
    <p>But the latest data could not be loaded, so totals and entries may be out of date. Do not record it again; try loading once more</p>
    <Disclosure summary="Loading details"><p className="mt-2 break-words text-xs text-text-secondary">{error}</p></Disclosure>
  </Alert>;
}
