"use client";
import Link from "next/link";
import { SignalIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency, formatCategory } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { CHART_CATEGORICAL, CHART_TOOLTIP_ITEM, CHART_TOOLTIP_STYLE } from "@/lib/chart-theme";

/** `previous` is last month's net amount for the same category (0 when it had none). */
export type CategoryExpensePoint = { category: string; amount: number; previous?: number };

/** "+฿120.00 vs last month" style label; null when there is nothing to compare. */
export function categoryChange(row: CategoryExpensePoint): { text: string; tone: "up" | "down" | "same" } | null {
  if (row.previous === undefined) return null;
  const diff = (Math.round(row.amount * 100) - Math.round(row.previous * 100)) / 100;
  // A category with nothing last month is not "worse"; keep it neutral rather than red.
  if (row.previous === 0 && row.amount > 0) return { text: "New this month", tone: "same" };
  if (diff === 0) return { text: "Same as last month", tone: "same" };
  return { text: `${diff > 0 ? "+" : "−"}${formatCurrency(Math.abs(diff))} vs last month`, tone: diff > 0 ? "up" : "down" };
}

/** Categories drawn as their own slice; the rest are summed into one "remaining" slice. The palette has six hues. */
const MAX_SLICES = CHART_CATEGORICAL.length;
const REST_LABEL = "Other categories";

export type CategorySlice = { category: string; amount: number; /** Share of the donut, 0 to 100. */ percent: number; /** How many categories were summed into a "remaining" slice; 0 for a single category. */ merged: number };

/**
 * Slices for the donut: positive categories, biggest first. A donut is a part-to-whole chart, so a net refund (a
 * negative amount) has no slice; it stays in the list below. Past six categories the smallest are merged into one
 * slice, since six hues is all the palette can tell apart.
 */
export function categorySlices(data: CategoryExpensePoint[]): CategorySlice[] {
  const positive = data.filter(row => row.amount > 0).sort((a, b) => b.amount - a.amount);
  const total = positive.reduce((sum, row) => sum + row.amount, 0);
  if (total <= 0) return [];
  const shown = positive.length > MAX_SLICES ? positive.slice(0, MAX_SLICES - 1) : positive;
  const rest = positive.slice(shown.length);
  const slices = shown.map(row => ({ category: row.category, amount: row.amount, merged: 0 }));
  if (rest.length) slices.push({ category: REST_LABEL, amount: rest.reduce((sum, row) => sum + row.amount, 0), merged: rest.length });
  return slices.map(slice => ({ ...slice, percent: slice.amount / total * 100 }));
}

const formatPercent = (percent: number) => percent < 1 ? "<1%" : `${Math.round(percent)}%`;

/** A donut of this month's spending by category, with the same numbers listed beside it (the list is what screen readers get). */
// The donut and the list sit side by side only when the CARD is wide enough (@lg = 32rem, a container query), not
// when the screen is: this card is a third of the page next to the sidebar, so a screen breakpoint left the list a
// sliver and its text broke one syllable per line.
export function ExpenseByCategoryChart({ data, className, monthStart }: { data: CategoryExpensePoint[]; className?: string; /** YYYY-MM-01 of the month shown; when given, each category links to its rows on the expenses page. */ monthStart?: string }) {
  const slices = categorySlices(data);
  const refunds = data.filter(row => row.amount < 0);
  const total = data.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  const sliceTotal = slices.reduce((sum, slice) => sum + slice.amount, 0);
  const rowOf = (name: string) => data.find(row => row.category === name);
  return <Card className={cn("h-full", className)}><CardHeader><CardTitle>Where the money goes</CardTitle><CardDescription>Net expenses after refunds · total {formatCurrency(total)}</CardDescription></CardHeader><CardContent>
    {slices.length ? <div className="@container"><div className="grid items-center gap-6 @lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <div className="relative mx-auto h-56 w-full max-w-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="amount" nameKey="category" innerRadius="64%" outerRadius="100%" paddingAngle={2} startAngle={90} endAngle={-270} stroke="var(--wds-color-surface-card)" strokeWidth={2}>
              {slices.map((slice, index) => <Cell key={slice.category} fill={CHART_CATEGORICAL[index]} />)}
            </Pie>
            {/* zIndex: the centre label below is a later sibling, so without it the label was drawn over the tooltip. */}
            <Tooltip wrapperStyle={{ zIndex: 10 }} contentStyle={CHART_TOOLTIP_STYLE} itemStyle={CHART_TOOLTIP_ITEM} formatter={(value, name) => [formatCurrency(Number(value)), String(name)]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xs text-chart-label">Total expenses</span>
          <span className="text-heading-sm font-semibold tabular-nums">{formatCurrency(sliceTotal)}</span>
        </div>
      </div>
      <ul className="space-y-3" aria-label="Net expenses by category, highest first">
        {slices.map((slice, index) => {
          const change = slice.merged ? null : categoryChange(rowOf(slice.category)!);
          return <li key={slice.category} className="flex items-start gap-3 text-sm">
            <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: CHART_CATEGORICAL[index] }} />
            <span className="min-w-0 flex-1">
              <span className="block">{monthStart && !slice.merged ? <Link href={`/expenses?month=${monthStart}&category=${encodeURIComponent(slice.category)}`} className="underline-offset-2 hover:underline">{formatCategory(slice.category)}</Link> : formatCategory(slice.category)}{slice.merged ? <span className="whitespace-nowrap text-text-secondary"> ({slice.merged} categories)</span> : null}</span>
              {change ? <span className={cn("block text-xs tabular-nums", change.tone === "up" ? "text-feedback-danger-foreground" : change.tone === "down" ? "text-feedback-success-foreground" : "text-text-secondary")}>{change.text}</span> : null}
            </span>
            <span className="shrink-0 text-right tabular-nums"><span className="block font-medium">{formatCurrency(slice.amount)}</span><span className="block text-xs text-text-secondary">{formatPercent(slice.percent)}</span></span>
          </li>;
        })}
        {refunds.map(row => <li key={row.category} className="flex items-start gap-3 text-sm">
          <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-full border border-border-strong" />
          <span className="min-w-0 flex-1">{formatCategory(row.category)}<span className="block text-xs text-text-secondary">Not in the ring because refunds exceed spending</span></span>
          <span className="shrink-0 text-right font-medium tabular-nums">Net refund {formatCurrency(row.amount)}</span>
        </li>)}
      </ul>
    </div></div> : <EmptyState size="sm" icon={<SignalIcon className="size-6" aria-hidden="true" />} title="No confirmed expenses this month yet" />}
  </CardContent></Card>;
}
