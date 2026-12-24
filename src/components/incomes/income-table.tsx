"use client";
import { incomeCategory } from "@/lib/transaction-analysis";
import { SignedAmount } from "@/components/shared/signed-amount";
import { AnalysisBadges, analysisSummary } from "@/components/shared/analysis-badges";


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
import { formatDate, formatSourceIfNotWeb, formatCategory } from "@/lib/format";
import { ColumnHeader } from "@/components/shared/column-header";
import { MobileSort } from "@/components/shared/mobile-sort";
import { otherCycleNote } from "@/lib/payday-cycle";
import type { SortState } from "@/lib/table-sort";
import type { Income } from "@/types/finance";
import { displayNote } from "@/lib/stored-labels";

export type IncomeSortColumn = "date" | "detail" | "category" | "amount";

const INCOME_COLUMNS: { column: IncomeSortColumn; label: string; align?: "right" }[] = [
  { column: "date", label: "Date" },
  { column: "detail", label: "Details" },
  { column: "category", label: "Income type" },
  { column: "amount", label: "Amount", align: "right" },
];

/** What the money was: the bank's description for Statement rows, otherwise the note. Mirrors the
 *  expense table's "Merchant / payee" column so both lists read date · who/what · category · amount · last column. */
export const incomeDetail = (income: Income) => income.statementOrigin?.description?.trim() || (income.note && displayNote(income.note.trim())) || null;

/** Says which cycle a salary paid early counts in, since its date is in the one before. */
function OtherCycleNote({ income, incomeDay }: { income: Income; incomeDay: number | null }) {
  const note = otherCycleNote(income, incomeDay);
  return note ? <span className="block text-xs font-normal text-text-secondary">{note}</span> : null;
}

/**
 * Income list — a full table on desktop and stacked cards on mobile,
 * with a single details entry point per row.
 */
export function IncomeTable({
  incomes,
  incomeDay,
  onView,
  sort,
  onSort,
}: {
  sort: SortState<IncomeSortColumn>;
  onSort: (column: IncomeSortColumn) => void;
  incomes: Income[];
  incomeDay: number | null;
  onView: (income: Income) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table caption="Income list">
          <TableHeader>
            <TableRow>
              {INCOME_COLUMNS.map(({ column, label, align }) => (
                <ColumnHeader key={column} label={label} align={align} sortDirection={sort.column === column ? sort.direction : null} onSort={() => onSort(column)} />
              ))}
              <TableHead className="w-12 text-right"><span className="sr-only">Details</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {incomes.map((income) => (
              <TableRow key={income.id} onClick={() => onView(income)} className="cursor-pointer transition-colors hover:bg-interactive-hover">
                <TableCell className="whitespace-nowrap text-text-secondary">
                  {formatDate(income.incomeDate)}
                </TableCell>
                <TableCell className="max-w-50 truncate font-medium">
                  {incomeDetail(income) ?? <span className="text-text-secondary">Not specified</span>}
                  <AnalysisBadges analysis={income.analysis} />
                  <OtherCycleNote income={income} incomeDay={incomeDay} />
                </TableCell>
                <TableCell>{formatCategory(incomeCategory(income))}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-feedback-success-foreground">
                  <SignedAmount sign="+" amount={income.amount} />
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); onView(income); }} aria-label={`View income ${formatCategory(incomeCategory(income))}, ${formatDate(income.incomeDate)}, ${income.amount}`}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile list: one compact row per entry */}
      <div className="md:hidden">
            <MobileSort columns={INCOME_COLUMNS} sort={sort} onSort={onSort} />
            <ul className="divide-y">
            {incomes.map((income) => (
                <li key={income.id} onClick={() => onView(income)} className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-interactive-hover">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{incomeDetail(income) ?? formatCategory(incomeCategory(income))}</p>
                    <p className="truncate text-caption text-text-secondary">
                      {[formatDate(income.incomeDate), formatCategory(incomeCategory(income)), formatSourceIfNotWeb(income.source), income.analysis ? analysisSummary(income.analysis) : null].filter(Boolean).join(" · ")}
                    </p>
                    <OtherCycleNote income={income} incomeDay={incomeDay} />
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-feedback-success-foreground">
                    <SignedAmount sign="+" amount={income.amount} />
                  </span>
                </li>
              ))}
            </ul>
      </div>
    </>
  );
}
