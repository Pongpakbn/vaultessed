"use client";

import { SignalIcon } from "@pongpakbn/icons";
import {
  CartesianGrid,
  Line,
  LineChart,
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
  CHART_ACCENT,
  CHART_AXIS_INK,
  CHART_GRID,
  CHART_TOOLTIP_ITEM,
  CHART_TOOLTIP_LABEL,
  CHART_TOOLTIP_STYLE,
  formatAxisTick,
} from "@/lib/chart-theme";
import { formatCurrency, formatDate } from "@/lib/format";
import type { DailyExpensePoint } from "@/lib/finance-calc";
import { cn } from "@/lib/utils";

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

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>แนวโน้มรายจ่ายรายวัน{periodLabel ? ` · ${periodLabel}` : ""}</CardTitle>
        <CardDescription>
          ยอดรายจ่ายที่ยืนยันแล้วก่อนหักเงินคืนของแต่ละวัน
          {hasData
            ? ` · ใช้จริง ${activeDays} วัน รวม ${formatCurrency(total)}`
            : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasData ? (
          <>
            <div
              role="img"
              aria-label={`กราฟเส้นแนวโน้มรายจ่ายรายวัน รวม ${formatCurrency(total)}`}
            >
              <ResponsiveContainer width="100%" height={280}>
                <LineChart
                  data={data}
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke={CHART_GRID}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="day"
                    interval={3}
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
                    cursor={{ stroke: CHART_GRID }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL}
                    itemStyle={CHART_TOOLTIP_ITEM}
                    labelFormatter={(_, payload) => {
                      const point = payload?.[0]?.payload as
                        | DailyExpensePoint
                        | undefined;
                      return point ? formatDate(point.date) : "";
                    }}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                  <Line
                    type="monotone"
                    dataKey="amount"
                    name="รายจ่าย"
                    stroke={CHART_ACCENT}
                    strokeWidth={2}
                    // Early in the month a line of one or two points is invisible: draw the points.
                    dot={data.filter(point => point.amount > 0).length <= 2 ? { r: 3, strokeWidth: 0, fill: CHART_ACCENT } : false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {/* Text summary for screen readers / no-chart contexts. */}
            <p className="sr-only">
              รายจ่ายรายวัน{periodLabel ? ` · ${periodLabel}` : "ของเดือนปัจจุบัน"} รวม {formatCurrency(total)}
              {data
                .filter((point) => point.amount > 0)
                .map(
                  (point) =>
                    ` วันที่ ${point.day} ${formatCurrency(point.amount)}`
                )
                .join(",")}
            </p>
          </>
        ) : (
          <EmptyState
            size="sm"
            icon={<SignalIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="ยังไม่มีข้อมูลรายจ่ายรายวัน"
            description="กราฟจะแสดงเมื่อมีรายจ่ายที่ยืนยันแล้ว"
          />
        )}
      </CardContent>
    </Card>
  );
}
