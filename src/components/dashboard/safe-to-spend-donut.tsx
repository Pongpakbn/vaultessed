"use client";

// How the balance splits: what can be spent against what is held back. Pre-computed numbers only; this draws them.

import type { ReactNode } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { CHART_CATEGORICAL, CHART_TOOLTIP_ITEM, CHART_TOOLTIP_STYLE } from "@/lib/chart-theme";
import { formatCurrency } from "@/lib/format";

export type DonutPart = { label: string; amount: number };

/** Parts with money in them, each with its share of the whole (0 to 100). */
export function donutShares(parts: DonutPart[]): { label: string; amount: number; percent: number }[] {
  const shown = parts.filter((p) => p.amount > 0);
  const total = shown.reduce((sum, p) => sum + p.amount, 0);
  return total > 0 ? shown.map((p) => ({ ...p, percent: (p.amount / total) * 100 })) : [];
}

/** Same look as the Reports donut (ExpenseByCategoryChart): ring with a centre total, then a list of dot, label, amount and share. */
export function SafeToSpendDonut({ parts, centerLabel, centerValue, footer }: { parts: DonutPart[]; centerLabel: string; centerValue: string; footer?: ReactNode }) {
  const shares = donutShares(parts);
  if (!shares.length) return <p className="text-sm text-text-secondary">ยังไม่มีเงินให้แบ่งสัดส่วน</p>;
  return (
    <div className="flex h-full flex-col justify-center gap-6">
      <div className="relative mx-auto h-56 w-full max-w-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={shares} dataKey="amount" nameKey="label" innerRadius="64%" outerRadius="100%" paddingAngle={2} startAngle={90} endAngle={-270} stroke="var(--wds-color-surface-card)" strokeWidth={2}>
              {shares.map((share, index) => <Cell key={share.label} fill={CHART_CATEGORICAL[index % CHART_CATEGORICAL.length]} />)}
            </Pie>
            <Tooltip wrapperStyle={{ zIndex: 10 }} contentStyle={CHART_TOOLTIP_STYLE} itemStyle={CHART_TOOLTIP_ITEM} formatter={(value, name) => [formatCurrency(Number(value)), String(name)]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xs text-text-secondary">{centerLabel}</span>
          <span className="text-heading-sm font-semibold tabular-nums">{centerValue}</span>
        </div>
      </div>
      <ul className="space-y-3" aria-label="เงินที่ใช้ได้และเงินที่กันไว้">
        {shares.map((share, index) => (
          <li key={share.label} className="flex items-start gap-3 text-sm">
            <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: CHART_CATEGORICAL[index % CHART_CATEGORICAL.length] }} />
            <span className="min-w-0 flex-1">{share.label}</span>
            <span className="shrink-0 text-right tabular-nums"><span className="block font-medium">{formatCurrency(share.amount)}</span><span className="block text-xs text-text-secondary">{share.percent < 1 ? "<1%" : `${Math.round(share.percent)}%`}</span></span>
          </li>
        ))}
      </ul>
      {footer ? <div className="border-t pt-3">{footer}</div> : null}
    </div>
  );
}
