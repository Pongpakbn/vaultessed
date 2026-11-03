"use client";

import { PiggyBank } from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

// Structural equivalents of recharts' internal value/name types —
// matching them lets the tooltip component satisfy ContentType without
// the package exporting the aliases directly.
type ChartValue = number | string | readonly (number | string)[];
type ChartName = number | string;

import { EmptyState } from "@/components/shared/empty-state";
import { BUDGET_STATUS_LABEL } from "@/components/budgets/budget-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CHART_AXIS_INK,
  CHART_BUDGET_STATUS,
  CHART_TOOLTIP_LABEL,
  CHART_TOOLTIP_STYLE,
  CHART_TRACK,
  formatAxisTick,
} from "@/lib/chart-theme";
import { BUDGET_WARNING_PERCENT, getBudgetStatus } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BudgetUsagePoint = {
  category: string;
  budget: number;
  used: number;
};

type BudgetRow = BudgetUsagePoint & {
  visualUsed: number;
  remaining: number;
  percent: number;
  percentLabel: string;
  status: ReturnType<typeof getBudgetStatus>;
};

/** Tooltip that spells out budget / used / remaining / status as text. */
function BudgetTooltip({
  active,
  payload,
}: TooltipContentProps<ChartValue, ChartName>) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as BudgetRow | undefined;
  if (!row) return null;

  return (
    <div style={CHART_TOOLTIP_STYLE}>
      <p style={CHART_TOOLTIP_LABEL}>{row.category}</p>
      <p className="text-muted-foreground">
        งบประมาณ {formatCurrency(row.budget)}
      </p>
      <p>ใช้ไป {formatCurrency(row.used)}</p>
      <p className="text-muted-foreground">
        {row.remaining < 0
          ? `เกินงบ ${formatCurrency(Math.abs(row.remaining))}`
          : `คงเหลือ ${formatCurrency(row.remaining)}`}
      </p>
      <p className="font-medium">
        สถานะ: {BUDGET_STATUS_LABEL[row.status]} ({row.percentLabel})
      </p>
    </div>
  );
}

/** Horizontal bars of budget usage per category, colored by status. */
export function BudgetUsageChart({
  data,
  className,
}: {
  data: BudgetUsagePoint[];
  className?: string;
}) {
  const hasData = data.length > 0;

  const rows: BudgetRow[] = data.map((point) => {
    const remaining = point.budget - point.used;
    const percent =
      point.budget > 0 ? (point.used / point.budget) * 100 : 0;
    return {
      ...point,
      visualUsed: Math.max(0, point.used),
      remaining,
      percent,
      percentLabel: point.used < 0 ? "เงินคืนสุทธิ" : `${Math.round(percent)}%`,
      status: getBudgetStatus(percent),
    };
  });

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>การใช้งบประมาณของแต่ละหมวด</CardTitle>
        <CardDescription>
          แถบคือยอดสุทธิหลังหักเงินคืนเทียบกับงบเต็ม (เงินคืนเกินยอดจ่ายแสดงแถบ 0) — เขียว ต่ำกว่า {BUDGET_WARNING_PERCENT}% · เหลือง
          {BUDGET_WARNING_PERCENT}–100% · แดง เกินงบ
        </CardDescription>
      </CardHeader>
      <CardContent className="relative">
        {hasData ? (
          <>
            <div
              role="img"
              aria-label="กราฟแท่งแนวนอนแสดงการใช้งบประมาณของแต่ละหมวดหมู่ เทียบยอดใช้จริงกับงบที่ตั้งไว้"
            >
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={rows}
                  layout="vertical"
                  barCategoryGap="32%"
                  margin={{ top: 4, right: 40, left: 0, bottom: 0 }}
                >
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                    tickFormatter={formatAxisTick}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={96}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: CHART_TRACK }}
                    content={BudgetTooltip}
                  />
                  <Bar
                    dataKey="visualUsed"
                    name="ยอดใช้ไป"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={16}
                    background={{ fill: CHART_TRACK }}
                  >
                    {rows.map((row) => (
                      <Cell
                        key={row.category}
                        fill={CHART_BUDGET_STATUS[row.status]}
                      />
                    ))}
                    <LabelList
                      dataKey="percentLabel"
                      position="right"
                      style={{ fill: CHART_AXIS_INK, fontSize: 11 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {/* Text summary for screen readers / no-chart contexts. */}
            <table className="sr-only">
              <caption>สรุปการใช้งบประมาณแยกตามหมวดหมู่</caption>
              <thead>
                <tr>
                  <th scope="col">หมวดหมู่</th>
                  <th scope="col">งบประมาณ</th>
                  <th scope="col">ใช้ไป</th>
                  <th scope="col">คงเหลือ</th>
                  <th scope="col">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.category}>
                    <th scope="row">{row.category}</th>
                    <td>{formatCurrency(row.budget)}</td>
                    <td>{formatCurrency(row.used)}</td>
                    <td>
                      {row.remaining < 0
                        ? `เกินงบ ${formatCurrency(Math.abs(row.remaining))}`
                        : formatCurrency(row.remaining)}
                    </td>
                    <td>
                      {BUDGET_STATUS_LABEL[row.status]} ({row.percentLabel})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <EmptyState
            icon={<PiggyBank className="size-8 text-muted-foreground/60" />}
            title="ยังไม่มีงบประมาณ"
            description="ตั้งงบรายหมวดในหน้างบประมาณเพื่อดูภาพรวมการใช้งบ"
          />
        )}
      </CardContent>
    </Card>
  );
}
