"use client";

import { SignalIcon } from "@pongpakbn/icons";
import { Chart } from "@pongpakbn/ui";

import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { DailyExpensePoint } from "@/lib/finance-calc";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";

// Chart uses one formatter for axis, tooltip and table; whole baht keeps the axis labels short enough not to be clipped.
const formatBaht = (value: number) => `฿${Math.round(value).toLocaleString("en-US")}`;

/** Daily expense trend for the current month (single series, no legend). */
export function DailyExpenseTrendChart({
  data,
  className,
  periodLabel,
}: {
  data: DailyExpensePoint[];
  className?: string;
  periodLabel?: string;
}) {
  // All-zero days still count as "no data" — show the empty state
  // instead of a flat zero line.
  const hasData = data.some((point) => point.amount > 0);
  const total = data.reduce((sum, point) => sum + point.amount, 0);
  const activeDays = data.filter((point) => point.amount > 0).length;

  // The design system's Chart brings its own caption, tooltip and "view as table" toggle, which also covers
  // the screen-reader summary this component used to write by hand.
  const title = `Daily spending trend${periodLabel ? ` · ${periodLabel}` : ""}`;
  const description = `Confirmed expenses per day, before refunds${hasData ? ` · ${plural(activeDays, "day")} with spending, ${formatCurrency(total)} in total` : ""}`;

  return (
    <Card className={cn("h-full", className)}>
      <CardContent>
        {hasData ? (
          <Chart
            type="line"
            title={title}
            description={description}
            data={data.map(point => ({ day: String(point.day), amount: point.amount }))}
            xKey="day"
            xLabel="Date"
            series={[{ key: "amount", label: "Expenses" }]}
            height={280}
            formatValue={formatBaht}
          />
        ) : (
          <EmptyState
            size="sm"
            icon={<SignalIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="No daily spending data yet"
            description="The chart appears once there are confirmed expenses"
          />
        )}
      </CardContent>
    </Card>
  );
}
