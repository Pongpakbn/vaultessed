"use client";
import { expenseCategory } from "@/lib/transaction-analysis";
import { SignedAmount } from "@pongpakbn/ui";
import { canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { AnalysisBadges } from "@/components/shared/analysis-badges";


import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { Badge } from "@/components/ui/badge";
import { ChevronRightIcon } from "@pongpakbn/icons";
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
  formatDate,
  formatSource,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Expense } from "@/types/finance";

/**
 * Expense list — a full table on desktop and stacked cards on mobile,
 * with a single details entry point per row.
 */
export function ExpenseTable({
  expenses,
  onView,
  selectedIds,
  onToggleSelection,
}: {
  expenses: Expense[];
  selectedIds?: string[];
  onToggleSelection?: (id: string) => void;
  onView: (expense: Expense) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table caption="รายการรายจ่าย">
          <TableHeader>
            <TableRow>
              {onToggleSelection && <TableHead className="w-12">เลือก</TableHead>}
              <TableHead>วันที่</TableHead>
              <TableHead>ร้านค้า / ผู้รับเงิน</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>สถานะ</TableHead>
              {/* Same last column as the incomes table, and the details the phone cards already show. */}
              <TableHead>ที่มา</TableHead>
              <TableHead className="w-12 text-right"><span className="sr-only">รายละเอียด</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.map((expense) => (
              <TableRow
                key={expense.id}
                onClick={() => onView(expense)}
                className={cn("cursor-pointer transition-colors hover:bg-interactive-hover", expense.status === "cancelled" && "[&>td]:text-text-secondary")}
              >
                {onToggleSelection && <TableCell><label onClick={event => event.stopPropagation()} className="-m-3 flex size-10 cursor-pointer items-center justify-center"><input type="checkbox" className="size-4 accent-action-primary-default" aria-label={`เลือกรายจ่ายวันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`} checked={selectedIds?.includes(expense.id) ?? false} disabled={!canBulkCategorize(expense)} onChange={() => onToggleSelection?.(expense.id)} /></label></TableCell>}
                <TableCell className="whitespace-nowrap text-text-secondary">
                  {formatDate(expense.expenseDate)}
                </TableCell>
                <TableCell className="max-w-50 truncate font-medium">
                  {expense.merchantName ?? (
                    <span className="text-text-secondary">ไม่ระบุ</span>
                  )}
                  <AnalysisBadges analysis={expense.analysis} />
                </TableCell>
                <TableCell>{formatCategory(expenseCategory(expense))}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-feedback-danger-foreground">
                  <span
                    className={cn(
                      expense.status === "cancelled" && "line-through"
                    )}
                  >
                    <SignedAmount sign="-" amount={expense.amount} />
                  </span>
                </TableCell>
                <TableCell>
                  <ExpenseStatusBadge status={expense.status} />
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">{formatSource(expense.source)}</Badge>
                    {expense.paymentMethod ? <Badge variant="secondary">{expense.paymentMethod}</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(expense); }} aria-label={`ดูรายละเอียดรายจ่าย ${expense.merchantName ?? "ไม่ระบุ"} วันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y md:hidden">
        {expenses.map((expense) => (
          <li
            key={expense.id}
            onClick={() => onView(expense)}
            className={cn(
              "p-4 cursor-pointer transition-colors hover:bg-interactive-hover",
              expense.status === "cancelled" && "text-text-secondary"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              {onToggleSelection && <label onClick={event => event.stopPropagation()} className="-m-3 flex size-10 cursor-pointer items-center justify-center"><input type="checkbox" className="size-4 accent-action-primary-default" aria-label={`เลือกรายจ่ายวันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`} checked={selectedIds?.includes(expense.id) ?? false} disabled={!canBulkCategorize(expense)} onChange={() => onToggleSelection?.(expense.id)} /></label>}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {expense.merchantName ?? "ไม่ระบุ"}
                </p>
                <p className="mt-0.5 text-xs text-text-secondary">
                  {formatDate(expense.expenseDate)} ·{" "}
                  {formatCategory(expenseCategory(expense))}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 text-sm font-bold tabular-nums text-feedback-danger-foreground",
                  expense.status === "cancelled" && "line-through"
                )}
              >
                <SignedAmount sign="-" amount={expense.amount} />
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <ExpenseStatusBadge status={expense.status} />
              <Badge variant="outline">{formatSource(expense.source)}</Badge>
              {expense.paymentMethod ? (
                <Badge variant="secondary">{expense.paymentMethod}</Badge>
              ) : null}
              <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(expense); }} aria-label={`ดูรายละเอียดรายจ่าย ${expense.merchantName ?? "ไม่ระบุ"} วันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
            </div>
            <AnalysisBadges analysis={expense.analysis} />
          </li>
        ))}
      </ul>
    </>
  );
}
