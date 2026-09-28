import { CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/dashboard/recent-expenses";
import { formatCategory, formatCurrency, formatDate, formatSource } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Expense } from "@/types/finance";

/** Expenses waiting for review, with confirm/cancel actions. */
export function PendingExpenses({
  expenses,
  onConfirm,
  onCancel,
  className,
}: {
  expenses: Expense[];
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
  className?: string;
}) {
  const hasPending = expenses.length > 0;

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>รายการรอตรวจสอบ</CardTitle>
        {hasPending ? (
          <Badge className="bg-warning-soft text-warning-strong">
            {expenses.length}
          </Badge>
        ) : null}
      </CardHeader>
      <CardContent>
        {hasPending ? (
          <ul className="space-y-3">
            {expenses.map((expense) => (
              <li
                key={expense.id}
                className="rounded-lg border p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {expense.merchantName ?? "ไม่ระบุร้าน"}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {formatDate(expense.expenseDate)} ·{" "}
                      {formatCategory(expense.category)}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-danger">
                    −{formatCurrency(expense.amount)}
                  </span>
                </div>

                {expense.note ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {expense.note}
                  </p>
                ) : null}

                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline">{formatSource(expense.source)}</Badge>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => onConfirm(expense.id)}
                      aria-label={`ยืนยันรายการ ${expense.merchantName ?? ""}`}
                    >
                      ยืนยัน
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onCancel(expense.id)}
                      aria-label={`ยกเลิกรายการ ${expense.merchantName ?? ""}`}
                    >
                      ยกเลิก
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="size-8 text-success/70" />}
            title="ไม่มีรายการรอตรวจสอบ"
            description="ทุกรายการได้รับการยืนยันแล้ว"
          />
        )}
      </CardContent>
    </Card>
  );
}
