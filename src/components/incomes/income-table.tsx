"use client";
import { incomeCategory } from "@/lib/transaction-analysis";
import { SignedAmount } from "@pongpakbn/ui";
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
import { formatDate, formatSourceLabel } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import type { Income } from "@/types/finance";

/** What the money was: the bank's description for Statement rows, otherwise the note. Mirrors the
 *  expense table's "ร้านค้า / ผู้รับเงิน" column so both lists read date · who/what · category · amount · last column. */
export const incomeDetail = (income: Income) => income.statementOrigin?.description?.trim() || income.note?.trim() || null;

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
        <Table caption="รายการรายรับ">
          <TableHeader>
            <TableRow>
              {onToggleSelection && <TableHead className="w-12">เลือก</TableHead>}
              <TableHead>วันที่</TableHead>
              <TableHead>รายละเอียด</TableHead>
              <TableHead>ประเภทรายรับ</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>ที่มา</TableHead>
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
                <TableCell className="max-w-50 truncate font-medium">
                  {incomeDetail(income) ?? <span className="text-text-secondary">ไม่ระบุ</span>}
                  <AnalysisBadges analysis={income.analysis} />
                </TableCell>
                <TableCell>{incomeCategory(income)}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-feedback-success-foreground">
                  <SignedAmount sign="+" amount={income.amount} />
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{formatSourceLabel(income.source)}</Badge>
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
                  {incomeDetail(income) ?? incomeCategory(income)}
                </p>
                <p className="mt-0.5 truncate text-xs text-text-secondary">
                  {formatDate(income.incomeDate)} · {incomeCategory(income)} · {formatSourceLabel(income.source)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-feedback-success-foreground">
                <SignedAmount sign="+" amount={income.amount} />
              </span>
            </div>

            <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(income); }} aria-label={`ดูรายละเอียดรายรับ ${incomeCategory(income)} วันที่ ${formatDate(income.incomeDate)} ยอด ${income.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
            <AnalysisBadges analysis={income.analysis} />
          </li>
        ))}
      </ul>
    </>
  );
}
