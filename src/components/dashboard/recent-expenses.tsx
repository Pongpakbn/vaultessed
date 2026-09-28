import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";

import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCategory, formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Expense } from "@/types/finance";

/** Latest expenses, newest first. */
export function RecentExpenses({
  expenses,
  className,
}: {
  expenses: Expense[];
  className?: string;
}) {
  const hasExpenses = expenses.length > 0;

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>รายจ่ายล่าสุด</CardTitle>
        {hasExpenses ? (
          <Link
            href="/expenses"
            className="flex items-center gap-1 text-sm text-primary hover:underline"
          >
            ดูทั้งหมด
            <ArrowRight className="size-3.5" />
          </Link>
        ) : null}
      </CardHeader>
      <CardContent>
        {hasExpenses ? (
          <ul className="divide-y">
            {expenses.map((expense) => (
              <li
                key={expense.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {expense.merchantName ?? "ไม่ระบุร้าน"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {formatDate(expense.expenseDate)} ·{" "}
                    {formatCategory(expense.category)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-bold tabular-nums text-danger">
                    −{formatCurrency(expense.amount)}
                  </span>
                  <ExpenseStatusBadge status={expense.status} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<Inbox className="size-8 text-muted-foreground/60" />}
            title="ยังไม่มีรายจ่าย"
            description="รายการที่บันทึกจะแสดงที่นี่"
          />
        )}
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1 px-6 py-10 text-center",
        className
      )}
    >
      {icon}
      <p className="mt-2 text-sm font-medium">{title}</p>
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
