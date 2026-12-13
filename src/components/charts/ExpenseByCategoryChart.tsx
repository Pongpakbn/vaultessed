"use client";
import { SignalIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CHART_METER } from "@/lib/chart-theme";

/** `previous` is last month's net amount for the same category (0 when it had none). */
export type CategoryExpensePoint = { category: string; amount: number; previous?: number };

/** "+฿120.00 จากเดือนก่อน" style label; null when there is nothing to compare. */
export function categoryChange(row: CategoryExpensePoint): { text: string; tone: "up" | "down" | "same" } | null {
  if (row.previous === undefined) return null;
  const diff = (Math.round(row.amount * 100) - Math.round(row.previous * 100)) / 100;
  // A category with nothing last month is not "worse"; keep it neutral rather than red.
  if (row.previous === 0 && row.amount > 0) return { text: "ใหม่เดือนนี้", tone: "same" };
  if (diff === 0) return { text: "เท่าเดือนก่อน", tone: "same" };
  return { text: `${diff > 0 ? "+" : "−"}${formatCurrency(Math.abs(diff))} จากเดือนก่อน`, tone: diff > 0 ? "up" : "down" };
}

/** Direct labels and one shared scale make categories comparable without
 * requiring color matching, hovering, or a separate legend. */
export function ExpenseByCategoryChart({ data, className }: { data: CategoryExpensePoint[]; className?: string }) {
  const sorted = [...data].sort((a, b) => b.amount - a.amount);
  const max = Math.max(...sorted.map(row => Math.abs(row.amount)), 1);
  const total = data.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  return <Card className={cn("h-full", className)}><CardHeader><CardTitle>ใช้จ่ายไปกับอะไร</CardTitle><CardDescription>รายจ่ายสุทธิหลังหักเงินคืน · รวม {formatCurrency(total)}</CardDescription></CardHeader><CardContent>
    {sorted.length ? <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1" aria-label="รายจ่ายสุทธิตามหมวด เรียงจากมากไปน้อย">{sorted.map(row => <li key={row.category} className="space-y-2"><div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm"><span>{row.category}</span><span className="ml-auto font-medium tabular-nums">{row.amount < 0 ? "เงินคืนสุทธิ " : ""}{formatCurrency(row.amount)}</span></div>{(() => { const change = categoryChange(row); return change ? <p className={cn("text-xs tabular-nums", change.tone === "up" ? "text-feedback-danger-foreground" : change.tone === "down" ? "text-feedback-success-foreground" : "text-text-secondary")}>{change.text}</p> : null; })()}<div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-background-subtle"><div className={cn("h-full rounded-full", row.amount < 0 && "bg-feedback-success-solid")} style={{ width: `${Math.abs(row.amount) / max * 100}%`, ...(row.amount < 0 ? {} : { backgroundColor: CHART_METER }) }} /></div></li>)}</ul> : <EmptyState size="sm" icon={<SignalIcon className="size-6" aria-hidden="true" />} title="ยังไม่มีรายจ่ายที่ยืนยันแล้วในเดือนนี้" />}
  </CardContent></Card>;
}
