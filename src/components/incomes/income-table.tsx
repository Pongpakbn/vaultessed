"use client";
import { incomeCategory } from "@/lib/transaction-analysis";
import { canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { AnalysisBadges } from "@/components/shared/analysis-badges";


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
import { SignedAmount } from "@/components/shared/signed-amount";
import { formatDate } from "@/lib/format";
import type { Income } from "@/types/finance";

/**
 * Income list — a full table on desktop and stacked cards on mobile,
 * with a single details entry point per row.
 */
export function IncomeTable({
  incomes,
  onView,
  selectedIds,
  onToggleSelection,
}: {
  incomes: Income[];
  selectedIds?: string[];
  onToggleSelection?: (id: string) => void;
  onView: (income: Income) => void;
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
              <TableHead className="w-12 text-right"><span className="sr-only">รายละเอียด</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {incomes.map((income) => (
              <TableRow key={income.id} onClick={() => onView(income)} className="cursor-pointer transition-colors hover:bg-interactive-hover">
                {onToggleSelection && <TableCell><label onClick={event => event.stopPropagation()} className="-m-3 flex size-10 cursor-pointer items-center justify-center"><input type="checkbox" className="size-4 accent-action-primary-default" aria-label={`เลือกรายรับวันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`} checked={selectedIds?.includes(income.id) ?? false} disabled={!canBulkCategorize(income)} onChange={() => onToggleSelection?.(income.id)} /></label></TableCell>}
                <TableCell className="whitespace-nowrap text-text-secondary">
                  {formatDate(income.incomeDate)}
                </TableCell>
                <TableCell className="font-medium">{incomeCategory(income)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-feedback-success-foreground">
                  <SignedAmount sign="+" amount={income.amount} />
                </TableCell>
                <TableCell className="max-w-55 truncate text-text-secondary">
                  {income.note ?? (
                    <span className="text-text-secondary/60">—</span>
                  )}
                  <AnalysisBadges analysis={income.analysis} />
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(income); }} aria-label={`ดูรายละเอียดรายรับ ${incomeCategory(income)} วันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y md:hidden">
        {incomes.map((income) => (
          <li key={income.id} onClick={() => onView(income)} className="p-4 cursor-pointer transition-colors hover:bg-interactive-hover">
            <div className="flex items-start justify-between gap-3">
              {onToggleSelection && <label onClick={event => event.stopPropagation()} className="-m-3 flex size-10 cursor-pointer items-center justify-center"><input type="checkbox" className="size-4 accent-action-primary-default" aria-label={`เลือกรายรับวันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`} checked={selectedIds?.includes(income.id) ?? false} disabled={!canBulkCategorize(income)} onChange={() => onToggleSelection?.(income.id)} /></label>}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {incomeCategory(income)}
                </p>
                <p className="mt-0.5 truncate text-xs text-text-secondary">
                  {formatDate(income.incomeDate)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-feedback-success-foreground">
                <SignedAmount sign="+" amount={income.amount} />
              </span>
            </div>

            {income.note ? (
              <p className="mt-1.5 truncate text-xs text-text-secondary">
                {income.note}
              </p>
            ) : null}

            <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(income); }} aria-label={`ดูรายละเอียดรายรับ ${incomeCategory(income)} วันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
            <AnalysisBadges analysis={income.analysis} />
          </li>
        ))}
      </ul>
    </>
  );
}
