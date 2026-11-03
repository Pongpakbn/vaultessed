"use client";

import { PieChart as PieChartIcon } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { EmptyState } from "@/components/shared/empty-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CHART_CATEGORICAL,
  CHART_SURFACE,
  CHART_TOOLTIP_ITEM,
  CHART_TOOLTIP_LABEL,
  CHART_TOOLTIP_STYLE,
} from "@/lib/chart-theme";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type CategoryExpensePoint = {
  category: string;
  amount: number;
};

/**
 * Donut of expenses by category. Slices are separated by a 2px surface
 * ring; the visible list below repeats name + amount + share as text so
 * identity never relies on color alone.
 */
export function ExpenseByCategoryChart({
  data,
  className,
}: {
  data: CategoryExpensePoint[];
  className?: string;
}) {
  const hasData = data.length > 0;
  const positive = data.filter(point => point.amount > 0);
  const positiveTotal = positive.reduce((sum, point) => sum + point.amount, 0);
  const total = data.reduce((sum, point) => sum + point.amount, 0);

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>รายจ่ายแยกตามหมวดหมู่</CardTitle>
        <CardDescription>
          ยอดสุทธิหลังหักเงินคืน · วงแหวนแสดงเฉพาะหมวดที่ยอดเป็นบวก {hasData ? `· รวม ${formatCurrency(total)}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasData ? (
          <>
            <div
              role="img"
              aria-label={`กราฟโดนัทสัดส่วนรายจ่ายตามหมวดหมู่ รวม ${formatCurrency(total)}`}
            >
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={positive}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius="58%"
                    outerRadius="82%"
                    startAngle={90}
                    endAngle={-270}
                    stroke={CHART_SURFACE}
                    strokeWidth={2}
                  >
                    {positive.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={
                          CHART_CATEGORICAL[
                            Math.max(0, positive.findIndex(p => p.category === entry.category)) % CHART_CATEGORICAL.length
                          ] as string
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL}
                    itemStyle={CHART_TOOLTIP_ITEM}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Visible text summary — doubles as the legend and the
                non-color encoding for accessibility. */}
            <ul className="mt-4 space-y-2">
              {data.map((entry) => {
                const percent =
                  positiveTotal > 0 ? Math.round((entry.amount / positiveTotal) * 100) : 0;
                return (
                  <li
                    key={entry.category}
                    className="flex items-center gap-2 text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          CHART_CATEGORICAL[
                            Math.max(0, positive.findIndex(p => p.category === entry.category)) % CHART_CATEGORICAL.length
                          ] as string,
                      }}
                    />
                    <span className="truncate text-muted-foreground">
                      {entry.category}
                    </span>
                    <span className="ml-auto shrink-0 font-medium tabular-nums">
                      {formatCurrency(entry.amount)}
                    </span>
                    <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      {entry.amount < 0 ? "เงินคืน" : `${percent}%`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <EmptyState
            icon={<PieChartIcon className="size-8 text-muted-foreground/60" />}
            title="ยังไม่มีข้อมูลรายจ่ายเดือนนี้"
            description="กราฟจะแสดงเมื่อมีรายจ่ายที่ยืนยันแล้ว"
          />
        )}
      </CardContent>
    </Card>
  );
}
