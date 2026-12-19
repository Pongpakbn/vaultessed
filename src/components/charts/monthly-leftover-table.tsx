import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { MonthlyFinancePoint } from "@/lib/finance-calc";
import { cn } from "@/lib/utils";

/**
 * What was left of each month on its own: income minus expense. There is deliberately no running total and nothing
 * is carried into the next month, so it is not the money in the bank (that needs a balance the owner enters).
 */
export function MonthlyLeftoverTable({ data, className, rangeLabel }: { data: MonthlyFinancePoint[]; className?: string; /** The window the rows cover, e.g. "ก.ค. 2026 – ธ.ค. 2026 (6 เดือน)"; the same window as the trend chart. */ rangeLabel?: string }) {
  const rows = [...data].reverse();
  return (
    <Card className={cn("flex h-full flex-col", className)}>
      <CardHeader>
        <CardTitle>เหลือแต่ละเดือน</CardTitle>
        <CardDescription>รายรับลบรายจ่ายของเดือนนั้นเท่านั้น ไม่ยกยอดไปเดือนถัดไป และไม่ใช่เงินคงเหลือในบัญชี{rangeLabel ? ` · ช่วงเดียวกับกราฟแนวโน้ม: ${rangeLabel}` : ""}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <EmptyState title="ยังไม่มีข้อมูลรายเดือน" description="จะแสดงเมื่อมีรายรับหรือรายจ่าย" /> : (
          <table className="w-full text-sm">
            <caption className="sr-only">รายรับ รายจ่าย และยอดเหลือของแต่ละเดือน</caption>
            <thead>
              <tr className="border-b text-left text-text-secondary">
                <th scope="col" className="py-2 pr-3 font-medium">เดือน</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">รายรับ</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">รายจ่าย</th>
                <th scope="col" className="py-2 text-right font-medium">เหลือ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const left = Math.round((row.income - row.expense) * 100) / 100;
                return (
                  <tr key={row.monthKey} className="border-b">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">{row.monthLabel}</th>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatCurrency(row.income)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatCurrency(row.expense)}</td>
                    <td className={cn("py-2 text-right font-medium tabular-nums", left < 0 && "text-feedback-danger-foreground")}>{left < 0 ? "−" : ""}{formatCurrency(Math.abs(left))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
