"use client";

import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "@/components/shared/row-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SignedAmount } from "@/components/shared/signed-amount";
import {
  formatCategory,
  formatDate,
  formatSource,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Expense } from "@/types/finance";

/**
 * Expense list — a full table on desktop and stacked cards on mobile,
 * both with edit/delete actions per row.
 */
export function ExpenseTable({
  expenses,
  onEdit,
  onDelete,
}: {
  expenses: Expense[];
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>วันที่</TableHead>
              <TableHead>ชื่อร้านค้า</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead className="hidden xl:table-cell">วิธีชำระเงิน</TableHead>
              <TableHead className="hidden xl:table-cell">แหล่งที่มา</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="w-24 text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.map((expense) => (
              <TableRow
                key={expense.id}
                className={cn(expense.status === "cancelled" && "opacity-60")}
              >
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDate(expense.expenseDate)}
                </TableCell>
                <TableCell className="max-w-50 truncate font-medium">
                  {expense.merchantName ?? (
                    <span className="text-muted-foreground">ไม่ระบุร้าน</span>
                  )}
                </TableCell>
                <TableCell>{formatCategory(expense.category)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-danger-strong">
                  <span
                    className={cn(
                      expense.status === "cancelled" && "line-through"
                    )}
                  >
                    <SignedAmount sign="−" amount={expense.amount} />
                  </span>
                </TableCell>
                <TableCell className="hidden whitespace-nowrap xl:table-cell">
                  {expense.paymentMethod ?? (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground xl:table-cell">
                  {formatSource(expense.source)}
                </TableCell>
                <TableCell>
                  <ExpenseStatusBadge status={expense.status} />
                </TableCell>
                <TableCell className="text-right">
                  <RowActions
                    onEdit={() => onEdit(expense)}
                    onDelete={() => onDelete(expense)}
                    editLabel={`แก้ไขรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                    deleteLabel={`ลบรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                    className="justify-end"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-3 md:hidden">
        {expenses.map((expense) => (
          <li
            key={expense.id}
            className={cn(
              "rounded-lg border p-3",
              expense.status === "cancelled" && "opacity-60"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {expense.merchantName ?? "ไม่ระบุร้าน"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(expense.expenseDate)} ·{" "}
                  {formatCategory(expense.category)}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 text-sm font-bold tabular-nums text-danger-strong",
                  expense.status === "cancelled" && "line-through"
                )}
              >
                <SignedAmount sign="−" amount={expense.amount} />
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <ExpenseStatusBadge status={expense.status} />
              <Badge variant="outline">{formatSource(expense.source)}</Badge>
              {expense.paymentMethod ? (
                <Badge variant="secondary">{expense.paymentMethod}</Badge>
              ) : null}
              <RowActions
                className="ml-auto"
                onEdit={() => onEdit(expense)}
                onDelete={() => onDelete(expense)}
                editLabel={`แก้ไขรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                deleteLabel={`ลบรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
              />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
