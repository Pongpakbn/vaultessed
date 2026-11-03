"use client";
import { expenseCategory } from "@/lib/transaction-analysis";
import { canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { AnalysisBadges } from "@/components/shared/analysis-badges";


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
import { isStatementRecord } from "@/lib/statement-record";
import { StatementOriginDetails } from "@/components/shared/statement-origin-details";

/**
 * Expense list — a full table on desktop and stacked cards on mobile,
 * both with edit/delete actions per row.
 */
export function ExpenseTable({
  expenses,
  onEdit,
  onDelete,
  onAnalyze,
  selectedIds,
  onToggleSelection,
}: {
  expenses: Expense[];
  selectedIds?: string[];
  onToggleSelection?: (id: string) => void;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
  onAnalyze?: (expense: Expense) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {onToggleSelection && <TableHead className="w-12">เลือก</TableHead>}
              <TableHead>วันที่</TableHead>
              <TableHead>ไปยัง</TableHead>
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
                {onToggleSelection && <TableCell><input type="checkbox" className="size-4 accent-primary" aria-label={`เลือกรายจ่ายวันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`} checked={selectedIds?.includes(expense.id) ?? false} disabled={!canBulkCategorize(expense)} onChange={() => onToggleSelection?.(expense.id)} /></TableCell>}
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDate(expense.expenseDate)}
                </TableCell>
                <TableCell className="max-w-50 truncate font-medium">
                  {expense.merchantName ?? (
                    <span className="text-muted-foreground">ไม่ระบุ</span>
                  )}
                  <AnalysisBadges analysis={expense.analysis} /><StatementOriginDetails record={expense} />
                </TableCell>
                <TableCell>{formatCategory(expenseCategory(expense))}</TableCell>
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
                    readOnly={isStatementRecord(expense)}
                    onAnalyze={onAnalyze ? () => onAnalyze(expense) : undefined}
                    onEdit={() => onEdit(expense)}
                    onDelete={() => onDelete(expense)}
                    editLabel={`แก้ไขรายการ ${expense.merchantName ?? "ไม่ระบุ"}`}
                    deleteLabel={`ลบรายการ ${expense.merchantName ?? "ไม่ระบุ"}`}
                    className="justify-end"
                  />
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
            className={cn(
              "p-4",
              expense.status === "cancelled" && "opacity-60"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              {onToggleSelection && <input type="checkbox" className="size-4 accent-primary" aria-label={`เลือกรายจ่ายวันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`} checked={selectedIds?.includes(expense.id) ?? false} disabled={!canBulkCategorize(expense)} onChange={() => onToggleSelection?.(expense.id)} />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {expense.merchantName ?? "ไม่ระบุ"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(expense.expenseDate)} ·{" "}
                  {formatCategory(expenseCategory(expense))}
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
                readOnly={isStatementRecord(expense)}
                    onAnalyze={onAnalyze ? () => onAnalyze(expense) : undefined}
                className="ml-auto"
                onEdit={() => onEdit(expense)}
                onDelete={() => onDelete(expense)}
                editLabel={`แก้ไขรายการ ${expense.merchantName ?? "ไม่ระบุ"}`}
                deleteLabel={`ลบรายการ ${expense.merchantName ?? "ไม่ระบุ"}`}
              />
            </div>
            <AnalysisBadges analysis={expense.analysis} /><StatementOriginDetails record={expense} />
          </li>
        ))}
      </ul>
    </>
  );
}
