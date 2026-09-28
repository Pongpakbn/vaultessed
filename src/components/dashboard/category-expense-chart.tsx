import { BarChart3 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/dashboard/recent-expenses";
import { formatCategory, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Horizontal bars of spending per category (CSS only — no chart library). */
export function CategoryExpenseChart({
  data,
  className,
}: {
  data: { category: string; total: number }[];
  className?: string;
}) {
  const hasData = data.length > 0;
  const max = data[0]?.total ?? 1;
  const grandTotal = data.reduce((sum, d) => sum + d.total, 0);

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>รายจ่ายแยกตามหมวดหมู่</CardTitle>
        {hasData ? (
          <span className="text-sm text-muted-foreground">
            รวม {formatCurrency(grandTotal)}
          </span>
        ) : null}
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ul className="space-y-3.5">
            {data.map(({ category, total }) => {
              const widthPercent = Math.max((total / max) * 100, 2);
              const share = grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
              return (
                <li key={category}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate">{formatCategory(category)}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatCurrency(total)}{" "}
                      <span className="text-xs">({share}%)</span>
                    </span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`${formatCategory(category)} ${formatCurrency(total)} คิดเป็น ${share}% ของรายจ่ายทั้งหมด`}
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={<BarChart3 className="size-8 text-muted-foreground/60" />}
            title="ยังไม่มีข้อมูลรายจ่ายเดือนนี้"
            description="กราฟจะแสดงเมื่อมีรายจ่ายที่ยืนยันแล้ว"
          />
        )}
      </CardContent>
    </Card>
  );
}
