"use client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type CategoryExpensePoint = { category: string; amount: number };

/** Direct labels and one shared scale make categories comparable without
 * requiring color matching, hovering, or a separate legend. */
export function ExpenseByCategoryChart({ data, className }: { data: CategoryExpensePoint[]; className?: string }) {
  const sorted = [...data].sort((a, b) => b.amount - a.amount);
  const max = Math.max(...sorted.map(row => Math.abs(row.amount)), 1);
  const total = data.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  return <Card className={cn("h-full", className)}><CardHeader><CardTitle>ใช้จ่ายไปกับอะไร</CardTitle><CardDescription>รายจ่ายสุทธิหลังหักเงินคืน · รวม {formatCurrency(total)}</CardDescription></CardHeader><CardContent>
    {sorted.length ? <ul className="space-y-5" aria-label="รายจ่ายสุทธิตามหมวด เรียงจากมากไปน้อย">{sorted.map(row => <li key={row.category} className="space-y-2"><div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm"><span>{row.category}</span><span className="ml-auto font-medium tabular-nums">{row.amount < 0 ? "เงินคืนสุทธิ " : ""}{formatCurrency(row.amount)}</span></div><div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-background-subtle"><div className={cn("h-full rounded-full", row.amount < 0 ? "bg-feedback-success-solid" : "bg-action-primary-default")} style={{ width: `${Math.abs(row.amount) / max * 100}%` }} /></div></li>)}</ul> : <p className="py-8 text-center text-sm text-text-secondary">ยังไม่มีรายจ่ายที่ยืนยันแล้วในเดือนนี้</p>}
  </CardContent></Card>;
}
