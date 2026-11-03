"use client";
import { incomeCategory } from "@/lib/transaction-analysis";
import { canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { AnalysisBadges } from "@/components/shared/analysis-badges";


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
import { formatDate } from "@/lib/format";
import type { Income } from "@/types/finance";
import { isStatementRecord } from "@/lib/statement-record";
import { StatementOriginDetails } from "@/components/shared/statement-origin-details";

/**
 * Income list — a full table on desktop and stacked cards on mobile,
 * both with edit/delete actions per row.
 */
export function IncomeTable({
  incomes,
  onEdit,
  onDelete,
  onAnalyze,
  selectedIds,
  onToggleSelection,
}: {
  incomes: Income[];
  selectedIds?: string[];
  onToggleSelection?: (id: string) => void;
  onEdit: (income: Income) => void;
  onDelete: (income: Income) => void;
  onAnalyze?: (income: Income) => void;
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
              <TableHead>ประเภทรายรับ</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>หมายเหตุ</TableHead>
              <TableHead className="w-24 text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {incomes.map((income) => (
              <TableRow key={income.id}>
                {onToggleSelection && <TableCell><input type="checkbox" className="size-4 accent-primary" aria-label={`เลือกรายรับวันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`} checked={selectedIds?.includes(income.id) ?? false} disabled={!canBulkCategorize(income)} onChange={() => onToggleSelection?.(income.id)} /></TableCell>}
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDate(income.incomeDate)}
                </TableCell>
                <TableCell className="font-medium">{incomeCategory(income)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-success-strong">
                  <SignedAmount sign="+" amount={income.amount} />
                </TableCell>
                <TableCell className="max-w-55 truncate text-muted-foreground">
                  {income.note ?? (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                  <AnalysisBadges analysis={income.analysis} /><StatementOriginDetails record={income} />
                </TableCell>
                <TableCell className="text-right">
                  <RowActions
                    readOnly={isStatementRecord(income)}
                    onAnalyze={onAnalyze ? () => onAnalyze(income) : undefined}
                    onEdit={() => onEdit(income)}
                    onDelete={() => onDelete(income)}
                    editLabel={`แก้ไขรายรับ ${incomeCategory(income)}`}
                    deleteLabel={`ลบรายรับ ${incomeCategory(income)}`}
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
        {incomes.map((income) => (
          <li key={income.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              {onToggleSelection && <input type="checkbox" className="size-4 accent-primary" aria-label={`เลือกรายรับวันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`} checked={selectedIds?.includes(income.id) ?? false} disabled={!canBulkCategorize(income)} onChange={() => onToggleSelection?.(income.id)} />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {incomeCategory(income)}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formatDate(income.incomeDate)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-success-strong">
                <SignedAmount sign="+" amount={income.amount} />
              </span>
            </div>

            {income.note ? (
              <p className="mt-1.5 truncate text-xs text-muted-foreground">
                {income.note}
              </p>
            ) : null}

            <RowActions
              readOnly={isStatementRecord(income)}
                    onAnalyze={onAnalyze ? () => onAnalyze(income) : undefined}
              className="mt-2 justify-end"
              onEdit={() => onEdit(income)}
              onDelete={() => onDelete(income)}
              editLabel={`แก้ไขรายรับ ${incomeCategory(income)}`}
              deleteLabel={`ลบรายรับ ${incomeCategory(income)}`}
            />
            <AnalysisBadges analysis={income.analysis} /><StatementOriginDetails record={income} />
          </li>
        ))}
      </ul>
    </>
  );
}
