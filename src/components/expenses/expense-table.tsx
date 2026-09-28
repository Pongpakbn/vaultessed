"use client";

import { Pencil, Trash2 } from "lucide-react";

import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatCategory,
  formatCurrency,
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
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>วันที่</TableHead>
              <TableHead>ชื่อร้านค้า</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>วิธีชำระเงิน</TableHead>
              <TableHead>แหล่งที่มา</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="w-[96px] text-right">จัดการ</TableHead>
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
                <TableCell className="max-w-[200px] truncate font-medium">
                  {expense.merchantName ?? (
                    <span className="text-muted-foreground">ไม่ระบุร้าน</span>
                  )}
                </TableCell>
                <TableCell>{formatCategory(expense.category)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-danger">
                  <span
                    className={cn(
                      expense.status === "cancelled" && "line-through"
                    )}
                  >
                    −{formatCurrency(expense.amount)}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {expense.paymentMethod ?? (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatSource(expense.source)}
                </TableCell>
                <TableCell>
                  <ExpenseStatusBadge status={expense.status} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onEdit(expense)}
                      aria-label={`แก้ไขรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => onDelete(expense)}
                      aria-label={`ลบรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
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
                  "shrink-0 text-sm font-bold tabular-nums text-danger",
                  expense.status === "cancelled" && "line-through"
                )}
              >
                −{formatCurrency(expense.amount)}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <ExpenseStatusBadge status={expense.status} />
              <Badge variant="outline">{formatSource(expense.source)}</Badge>
              {expense.paymentMethod ? (
                <Badge variant="secondary">{expense.paymentMethod}</Badge>
              ) : null}
              <span className="ml-auto flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onEdit(expense)}
                  aria-label={`แก้ไขรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  onClick={() => onDelete(expense)}
                  aria-label={`ลบรายการ ${expense.merchantName ?? "ไม่ระบุร้าน"}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
