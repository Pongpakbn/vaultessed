"use client";
import { expenseCategory } from "@/lib/transaction-analysis";
import { SignedAmount } from "@pongpakbn/ui";
import { canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { AnalysisBadges, analysisSummary } from "@/components/shared/analysis-badges";


import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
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
  formatSourceIfNotWeb,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { ColumnHeader } from "@/components/shared/column-header";
import type { SortState } from "@/lib/table-sort";
import type { Expense } from "@/types/finance";

export type ExpenseSortColumn = "date" | "merchant" | "category" | "amount" | "status";

const EXPENSE_COLUMNS: { column: ExpenseSortColumn; label: string; align?: "right" }[] = [
  { column: "date", label: "วันที่" },
  { column: "merchant", label: "ร้านค้า / ผู้รับเงิน" },
  { column: "category", label: "หมวดหมู่" },
  { column: "amount", label: "จำนวนเงิน", align: "right" },
  { column: "status", label: "สถานะ" },
];

/**
 * Expense list — a full table on desktop and stacked cards on mobile,
 * with a single details entry point per row.
 */
export function ExpenseTable({
  expenses,
  onView,
  selectedIds,
  onToggleSelection,
  sort,
  onSort,
}: {
  sort: SortState<ExpenseSortColumn>;
  onSort: (column: ExpenseSortColumn) => void;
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
              {EXPENSE_COLUMNS.map(({ column, label, align }) => (
                <ColumnHeader key={column} label={label} align={align} sortDirection={sort.column === column ? sort.direction : null} onSort={() => onSort(column)} />
              ))}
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
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(expense); }} aria-label={`ดูรายละเอียดรายจ่าย ${expense.merchantName ?? "ไม่ระบุ"} วันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile list: one compact row per entry */}
      <div className="md:hidden">
            <ul className="divide-y">
            {expenses.map((expense) => (
                <li
                  key={expense.id}
                  onClick={() => onView(expense)}
                  className={cn(
                    "flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-interactive-hover",
                    expense.status === "cancelled" && "text-text-secondary"
                  )}
                >
                  {onToggleSelection && <label onClick={event => event.stopPropagation()} className="-m-3 flex size-10 shrink-0 cursor-pointer items-center justify-center"><input type="checkbox" className="size-4 accent-action-primary-default" aria-label={`เลือกรายจ่ายวันที่ ${formatDate(expense.expenseDate)} ยอด ${expense.amount}`} checked={selectedIds?.includes(expense.id) ?? false} disabled={!canBulkCategorize(expense)} onChange={() => onToggleSelection?.(expense.id)} /></label>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{expense.merchantName ?? "ไม่ระบุ"}</p>
                    <p className="truncate text-caption text-text-secondary">
                      {[formatDate(expense.expenseDate), formatCategory(expenseCategory(expense)), formatSourceIfNotWeb(expense.source), expense.paymentMethod, expense.analysis ? analysisSummary(expense.analysis) : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn("text-sm font-bold tabular-nums text-feedback-danger-foreground", expense.status === "cancelled" && "line-through")}>
                      <SignedAmount sign="-" amount={expense.amount} />
                    </span>
                    <ExpenseStatusBadge status={expense.status} />
                  </div>
                </li>
              ))}
            </ul>
      </div>
    </>
  );
}
