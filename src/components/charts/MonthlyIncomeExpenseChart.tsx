"use client";

import { SignalIcon } from "@pongpakbn/icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/shared/empty-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CHART_AXIS_INK,
  CHART_BAR_CURSOR,
  CHART_EXPENSE,
  CHART_GRID_STROKE,
  CHART_INCOME,
  CHART_TOOLTIP_ITEM,
  CHART_TOOLTIP_LABEL,
  CHART_TOOLTIP_STYLE,
  formatAxisTick,
} from "@/lib/chart-theme";
import { formatCurrency } from "@/lib/format";
import type { MonthlyFinancePoint } from "@/lib/finance-calc";
import { cn } from "@/lib/utils";

/** Grouped bars of monthly income vs expense. */
export function MonthlyIncomeExpenseChart({
  data,
  className,
  headerAction,
}: {
  data: MonthlyFinancePoint[];
  className?: string;
  /** Range control shown in the card header. */
  headerAction?: React.ReactNode;
}) {
  const hasData = data.length > 0;
  const first = data[0]?.monthLabel ?? "";
  const last = data[data.length - 1]?.monthLabel ?? "";

  return (
    <Card className={cn("flex h-full flex-col", className)}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle>Monthly income and expenses</CardTitle>
            <CardDescription>
              Income compared with net expenses after refunds, without transfers between accounts (baht)
            </CardDescription>
          </div>
          {headerAction}
        </div>
      </CardHeader>
      <CardContent className="relative flex flex-1 flex-col">
        {hasData ? (
          <>
            <div
              className="min-h-72 flex-1"
              role="img"
              aria-label={`Bar chart of monthly income and expenses, ${first} to ${last}`}
            >
              <ResponsiveContainer width="100%" height="100%" minHeight={288}>
                <BarChart
                  data={data}
                  barGap={4}
                  barCategoryGap="24%"
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke={CHART_GRID_STROKE}
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="monthLabel"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                    tickFormatter={formatAxisTick}
                  />
                  <Tooltip
                    cursor={{ fill: CHART_BAR_CURSOR, stroke: "none" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL}
                    itemStyle={CHART_TOOLTIP_ITEM}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    formatter={(value) => (
                      <span className="text-text-secondary">{value}</span>
                    )}
                  />
                  <Bar
                    dataKey="income"
                    name="Income"
                    fill={CHART_INCOME}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="expense"
                    name="Net expenses"
                    fill={CHART_EXPENSE}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {/* Text summary for screen readers / no-chart contexts. */}
            <table className="sr-only">
              <caption>
                Monthly income and expenses, {first} to {last}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Income</th>
                  <th scope="col">Expenses</th>
                </tr>
              </thead>
              <tbody>
                {data.map((point) => (
                  <tr key={point.monthKey}>
                    <th scope="row">{point.monthLabel}</th>
                    <td>{formatCurrency(point.income)}</td>
                    <td>{formatCurrency(point.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <EmptyState
            size="sm"
            icon={<SignalIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="No monthly data yet"
            description="The chart appears once there is income or spending"
          />
        )}
      </CardContent>
    </Card>
  );
}
