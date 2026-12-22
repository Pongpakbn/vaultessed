"use client";
import { expenseCategory } from "@/lib/transaction-analysis";
import { SignedAmount } from "@/components/shared/signed-amount";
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
import { MobileSort } from "@/components/shared/mobile-sort";
import type { SortState } from "@/lib/table-sort";
import type { Expense } from "@/types/finance";
import { displayMerchantName } from "@/lib/merchant-name";
import { storedLabel } from "@/lib/stored-labels";

export type ExpenseSortColumn = "date" | "merchant" | "category" | "amount" | "status";

const EXPENSE_COLUMNS: { column: ExpenseSortColumn; label: string; align?: "right" }[] = [
  { column: "date", label: "Date" },
  { column: "merchant", label: "Merchant / payee" },
  { column: "category", label: "Category" },
  { column: "amount", label: "Amount", align: "right" },
  { column: "status", label: "Status" },
];

/**
 * Expense list — a full table on desktop and stacked cards on mobile,
 * with a single details entry point per row.
 */
export function ExpenseTable({
  expenses,
  onView,
  sort,
  onSort,
}: {
  sort: SortState<ExpenseSortColumn>;
  onSort: (column: ExpenseSortColumn) => void;
  expenses: Expense[];
  onView: (expense: Expense) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table caption="Expense list">
          <TableHeader>
            <TableRow>
              {EXPENSE_COLUMNS.map(({ column, label, align }) => (
                <ColumnHeader key={column} label={label} align={align} sortDirection={sort.column === column ? sort.direction : null} onSort={() => onSort(column)} />
              ))}
              <TableHead className="w-12 text-right"><span className="sr-only">Details</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.map((expense) => (
              <TableRow
                key={expense.id}
                onClick={() => onView(expense)}
                className={cn("cursor-pointer transition-colors hover:bg-interactive-hover", expense.status === "cancelled" && "[&>td]:text-text-secondary")}
              >
                <TableCell className="whitespace-nowrap text-text-secondary">
                  {formatDate(expense.expenseDate)}
                </TableCell>
                <TableCell className="max-w-50 truncate font-medium">
                  <span className={cn(expense.status === "cancelled" && "line-through")}>
                    {displayMerchantName(expense.merchantName) ?? (
                      <span className="text-text-secondary">Not specified</span>
                    )}
                  </span>
                  <AnalysisBadges analysis={expense.analysis} />
                </TableCell>
                <TableCell>{formatCategory(expenseCategory(expense))}</TableCell>
                <TableCell className={cn("whitespace-nowrap text-right font-bold tabular-nums", expense.status === "cancelled" ? "text-text-secondary" : "text-feedback-danger-foreground")}>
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
                  <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(expense); }} aria-label={`View expense ${displayMerchantName(expense.merchantName) ?? "Not specified"}, ${formatDate(expense.expenseDate)}, ${expense.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile list: one compact row per entry */}
      <div className="md:hidden">
            <MobileSort columns={EXPENSE_COLUMNS} sort={sort} onSort={onSort} />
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
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-sm font-semibold", expense.status === "cancelled" && "line-through")}>{displayMerchantName(expense.merchantName) ?? "Not specified"}</p>
                    <p className="truncate text-caption text-text-secondary">
                      {[formatDate(expense.expenseDate), formatCategory(expenseCategory(expense)), formatSourceIfNotWeb(expense.source), expense.paymentMethod && storedLabel(expense.paymentMethod), expense.analysis ? analysisSummary(expense.analysis) : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn("text-sm font-bold tabular-nums", expense.status === "cancelled" ? "text-text-secondary line-through" : "text-feedback-danger-foreground")}>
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
