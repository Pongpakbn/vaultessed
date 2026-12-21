"use client";

import { TrendingUpIcon } from "@/components/shared/app-icons";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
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
  CHART_CURSOR,
  CHART_GRID_STROKE,
  CHART_TOOLTIP_ITEM,
  CHART_TOOLTIP_LABEL,
  CHART_TOOLTIP_STYLE,
  formatAxisTick,
} from "@/lib/chart-theme";
import { formatCurrency, formatDate } from "@/lib/format";
import type { CashFlowPoint } from "@/lib/finance-calc";
import { cn } from "@/lib/utils";

/**
 * End-of-day balance walk as an area chart. Invisible "รายรับ" / "รายจ่าย"
 * lines exist only so the tooltip can spell out the day's flows alongside
 * the balance.
 */
export function CashFlowChart({
  data,
  anchored,
  className,
  periodLabel,
}: {
  data: CashFlowPoint[];
  /** True when the walk starts from the real (live) balance; false =
   *  it starts from 0 on the 1st and shows only this month's net flow. */
  anchored: boolean;
  className?: string;
  periodLabel?: string;
}) {
  const hasData = data.length > 0;
  const latest = data[data.length - 1];

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>
          {anchored ? "กระแสเงินสด (ยอดคงเหลือปลายวัน)" : "กระแสเงินสดสุทธิสะสม"}
          {periodLabel ? ` · ${periodLabel}` : ""}
        </CardTitle>
        <CardDescription>
          {anchored
            ? "วางเมาส์เพื่อดูยอดต้นวัน รายรับ รายจ่าย และยอดคงเหลือของแต่ละวัน"
            : "เริ่มจาก 0 ณ วันที่ 1 ของเดือนที่แสดง · รายรับ − รายจ่าย ไม่ใช่ยอดเงินในบัญชี"}
          {latest ? ` · ล่าสุด ${formatCurrency(latest.endBalance)}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="relative">
        {hasData ? (
          <>
            <div
              role="img"
              aria-label={`กราฟพื้นที่แสดง${anchored ? "ยอดเงินคงเหลือปลายวัน" : "กระแสเงินสดสุทธิสะสม"}${periodLabel ? ` เดือน${periodLabel}` : ""} ล่าสุด ${formatCurrency(
                latest.endBalance
              )}`}
            >
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={data}
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="cashflow-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_ACCENT} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={CHART_ACCENT} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke={CHART_GRID_STROKE}
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="dayLabel"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    domain={["auto", "auto"]}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                    tickFormatter={formatAxisTick}
                  />
                  <Tooltip
                    cursor={{ stroke: CHART_CURSOR, strokeDasharray: "3 3" }}
                    contentStyle={CHART_TOOLTIP_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL}
                    itemStyle={CHART_TOOLTIP_ITEM}
                    labelFormatter={(_, payload) => {
                      const point = payload?.[0]?.payload as
                        | CashFlowPoint
                        | undefined;
                      return point ? formatDate(point.date) : "";
                    }}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                  <Area
                    type="monotone"
                    dataKey="endBalance"
                    name="ยอดคงเหลือปลายวัน"
                    stroke={CHART_ACCENT}
                    strokeWidth={2}
                    fill="url(#cashflow-fill)"
                    // One or two days in, the area has no width: draw the points so the chart is not blank.
                    dot={data.length <= 2 ? { r: 3, strokeWidth: 0, fill: CHART_ACCENT } : false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                  />
                  {/* Tooltip-only series (invisible lines). */}
                  <Line
                    type="monotone"
                    dataKey="startBalance"
                    name="ยอดต้นวัน"
                    stroke="transparent"
                    strokeWidth={0}
                    dot={false}
                    activeDot={false}
                    legendType="none"
                  />
                  <Line
                    type="monotone"
                    dataKey="income"
                    name="เงินเข้า (รวมเงินคืน)"
                    stroke="transparent"
                    strokeWidth={0}
                    dot={false}
                    activeDot={false}
                    legendType="none"
                  />
                  <Line
                    type="monotone"
                    dataKey="expense"
                    name="รายจ่าย"
                    stroke="transparent"
                    strokeWidth={0}
                    dot={false}
                    activeDot={false}
                    legendType="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {/* Text summary for screen readers / no-chart contexts. */}
            <table className="sr-only">
              <caption>สรุปกระแสเงินสดรายวันที่มีรายการเคลื่อนไหว</caption>
              <thead>
                <tr>
                  <th scope="col">วันที่</th>
                  <th scope="col">ยอดต้นวัน</th>
                  <th scope="col">รายรับ</th>
                  <th scope="col">รายจ่าย</th>
                  <th scope="col">ยอดคงเหลือ</th>
                </tr>
              </thead>
              <tbody>
                {data.map((point) => (
                  <tr key={point.date}>
                    <th scope="row">{formatDate(point.date)}</th>
                    <td>{formatCurrency(point.startBalance)}</td>
                    <td>{formatCurrency(point.income)}</td>
                    <td>{formatCurrency(point.expense)}</td>
                    <td>{formatCurrency(point.endBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <EmptyState
            size="sm"
            icon={<TrendingUpIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="ยังไม่มีข้อมูลกระแสเงินสด"
            description="กราฟจะแสดงเมื่อมีรายรับหรือรายจ่าย"
          />
        )}
      </CardContent>
    </Card>
  );
}
