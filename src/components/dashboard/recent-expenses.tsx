import { ArrowRightIcon, ListIcon } from "@pongpakbn/icons";
import Link from "next/link";

import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCategory, formatDate } from "@/lib/format";
import { EmptyState } from "@/components/shared/empty-state";
import { SignedAmount } from "@/components/shared/signed-amount";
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
            className="flex min-h-10 items-center gap-1 text-sm text-text-link hover:underline"
          >
            ดูทั้งหมด
            <ArrowRightIcon className="size-3.5" />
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
                    {expense.merchantName ?? "ไม่ระบุ"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-text-secondary">
                    {formatDate(expense.expenseDate)} ·{" "}
                    {formatCategory(expense.category)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-bold tabular-nums text-feedback-danger-foreground">
                    <SignedAmount sign="−" amount={expense.amount} />
                  </span>
                  <ExpenseStatusBadge status={expense.status} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<ListIcon className="size-8 text-text-secondary/60" />}
            title="ยังไม่มีรายจ่าย"
            description="รายการที่บันทึกจะแสดงที่นี่"
          />
        )}
      </CardContent>
    </Card>
  );
}
