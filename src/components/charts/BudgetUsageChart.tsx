"use client";

import { CardsIcon } from "@pongpakbn/icons";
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
  /** Bar length: share of the budget used, so it agrees with the % label and the budget cards' meters. */
  visualPercent: number;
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
      <p className="text-text-secondary">
        งบประมาณ {formatCurrency(row.budget)}
      </p>
      <p>ใช้ไป {formatCurrency(row.used)}</p>
      <p className="text-text-secondary">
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
      visualPercent: point.budget > 0 ? Math.max(0, (point.used / point.budget) * 100) : 0,
      remaining,
      percent,
      percentLabel: point.used < 0 ? "เงินคืนสุทธิ" : `${Math.round(percent)}%`,
      status: getBudgetStatus(percent),
    };
  });

  // 0–100% (more when a category is over budget), in 25% steps.
  const axisMax = Math.max(100, Math.ceil(Math.max(0, ...rows.map(row => row.visualPercent)) / 25) * 25);
  const axisTicks = Array.from({ length: axisMax / 25 + 1 }, (_, index) => index * 25);

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>การใช้งบประมาณของแต่ละหมวด</CardTitle>
        <CardDescription>
          แถบคือยอดสุทธิหลังหักเงินคืนเทียบกับงบเต็ม (เงินคืนเกินยอดจ่ายแสดงแถบ 0)
        </CardDescription>
        {/* Swatches, not colour names: the "ok" colour is the theme's ink, not green. */}
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary" aria-label="ความหมายของสีแถบ">
          {([["ok", `อยู่ในงบ (ต่ำกว่า ${BUDGET_WARNING_PERCENT}%)`], ["warning", `ใกล้เกินงบ (${BUDGET_WARNING_PERCENT}–100%)`], ["over", "เกินงบ"]] as const).map(([status, label]) => (
            <li key={status} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: CHART_BUDGET_STATUS[status] }} />
              {label}
            </li>
          ))}
        </ul>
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
                    domain={[0, axisMax]}
                    ticks={axisTicks}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: CHART_AXIS_INK, fontSize: 12 }}
                    tickFormatter={(value: number) => `${value}%`}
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
                    dataKey="visualPercent"
                    name="ใช้ไปแล้ว"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={16}
                    // A 0% category still gets a sliver, so its "0%" label is drawn instead of an empty row.
                    minPointSize={2}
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
                      style={{ fill: CHART_AXIS_INK, fontSize: 12 }}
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
            size="sm"
            icon={<CardsIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="ยังไม่มีงบประมาณ"
            description="ตั้งงบรายหมวดในหน้างบประมาณเพื่อดูภาพรวมการใช้งบ"
          />
        )}
      </CardContent>
    </Card>
  );
}
