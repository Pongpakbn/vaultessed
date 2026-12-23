"use client";

import { EditIcon, HistoryIcon, TrashIcon } from "@pongpakbn/icons";
import { ActionMenu } from "@pongpakbn/ui";
import { ColumnHeader } from "@/components/shared/column-header";
import { MobileSort } from "@/components/shared/mobile-sort";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  daysBetweenISO,
  nextDueDateISO,
  toBangkokISODate,
} from "@/lib/finance-calc";
import {
  formatBillSchedule,
  formatCategory,
  formatCurrency,
  formatDate,
  formatDueIn,
} from "@/lib/format";
import type { BillSortColumn } from "@/lib/bill-filter";
import { billDueTone } from "@/lib/status-tone";
import type { SortState } from "@/lib/table-sort";
import { cn } from "@/lib/utils";
import type { RecurringBill } from "@/types/finance";

const BILL_COLUMNS: { column: BillSortColumn; label: string; align?: "right" }[] = [
  { column: "name", label: "Bill name" },
  { column: "amount", label: "Amount", align: "right" },
  { column: "due", label: "Due day" },
  { column: "category", label: "Category" },
  { column: "status", label: "Track" },
];

/** "Next <date>", with a due-soon or overdue pill in front when the
 *  date is close or past. */
function NextDue({ bill, now }: { bill: RecurringBill; now: Date }) {
  if (!bill.isActive) return <>Paused · no reminders, no money set aside</>;
  const due = nextDueDateISO(bill, now);
  const daysUntil = daysBetweenISO(toBangkokISODate(now), due);
  const tone = billDueTone(daysUntil);
  if (tone === "neutral") return <>Next {formatDate(due)}</>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <StatusBadge tone={tone}>{formatDueIn(daysUntil)}</StatusBadge>
      {formatDate(due)}
    </span>
  );
}

/**
 * Recurring bill list — a full table on desktop and stacked cards on
 * mobile, with an inline active toggle plus edit/delete per row.
 */
export function BillTable({
  bills,
  now,
  sort,
  onSort,
  togglingId,
  onEdit,
  onDelete,
  onToggleActive,
  onPay,
  onHistory,
}: {
  bills: RecurringBill[];
  now: Date;
  sort: SortState<BillSortColumn>;
  onSort: (column: BillSortColumn) => void;
  /** id of the bill whose active toggle is being written, if any —
   *  switches are disabled while a toggle is in flight. */
  togglingId?: string | null;
  onEdit: (bill: RecurringBill) => void;
  onDelete: (bill: RecurringBill) => void;
  onToggleActive: (bill: RecurringBill, isActive: boolean) => void;
  /** Records the bill's next unpaid occurrence as paid. */
  onPay: (bill: RecurringBill, dueDate: string) => void;
  /** Opens the bill's payment history. */
  onHistory: (bill: RecurringBill) => void;
}) {
  /** `keepSpace`: a paused bill's table row keeps an invisible button's width, so every row's "…" lines up. */
  const payButton = (bill: RecurringBill, keepSpace = false) =>
    bill.isActive ? (
      <Button
        variant="outline"
        size="sm"
        onClick={() => onPay(bill, nextDueDateISO(bill, now))}
        aria-label={`Mark ${bill.name} due ${formatDate(nextDueDateISO(bill, now))} as paid`}
      >
        Mark paid
      </Button>
    ) : keepSpace ? (
      <span aria-hidden="true" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "invisible")}>Mark paid</span>
    ) : null;
  const menu = (bill: RecurringBill) => (
    <ActionMenu
      label={`Options for ${bill.name}`}
      items={[
        { label: "Payment history", icon: <HistoryIcon />, onSelect: () => onHistory(bill) },
        { label: "Edit bill", icon: <EditIcon />, onSelect: () => onEdit(bill) },
        { label: "Delete bill", icon: <TrashIcon />, destructive: true, onSelect: () => onDelete(bill) },
      ]}
    />
  );

  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table caption="Bill list">
          <TableHeader>
            <TableRow>
              {BILL_COLUMNS.map(({ column, label, align }) => (
                <ColumnHeader key={column} label={label} align={align} sortDirection={sort.column === column ? sort.direction : null} onSort={() => onSort(column)} />
              ))}
              <TableHead className="w-40 text-right"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.map((bill) => (
              <TableRow
                key={bill.id}
                className={cn(!bill.isActive && "[&>td]:text-text-secondary")}
              >
                <TableCell className="font-medium">{bill.name}{bill.cardAccountId ? <span className="block text-xs font-normal text-text-secondary">Credit card payment, paid by transfer to the card</span> : null}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {formatCurrency(bill.amount)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatBillSchedule(bill)}
                  <span className="block text-xs text-text-secondary">
                    <NextDue bill={bill} now={now} />
                  </span>
                </TableCell>
                <TableCell>{formatCategory(bill.category)}</TableCell>
                <TableCell>
                  <Switch
                    checked={bill.isActive}
                    disabled={togglingId != null}
                    onCheckedChange={(checked) =>
                      onToggleActive(bill, Boolean(checked))
                    }
                    aria-label={`${bill.isActive ? "Pause tracking" : "Resume tracking"} ${bill.name}`}
                  />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    {payButton(bill, true)}
                    {menu(bill)}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      {bills.length > 0 ? <MobileSort columns={BILL_COLUMNS} sort={sort} onSort={onSort} /> : null}
      <ul className="divide-y md:hidden">
        {bills.map((bill) => (
          <li
            key={bill.id}
            className={cn("p-4", !bill.isActive && "text-text-secondary")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{bill.name}</p>
                {bill.cardAccountId ? <p className="mt-0.5 text-xs text-text-secondary">Credit card payment, paid by transfer to the card</p> : null}
                <p className="mt-0.5 text-xs text-text-secondary">
                  {formatBillSchedule(bill)} · {formatCategory(bill.category)}
                </p>
                <p className="mt-0.5 text-xs text-text-secondary">
                  <NextDue bill={bill} now={now} />
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatCurrency(bill.amount)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Switch
                  checked={bill.isActive}
                  disabled={togglingId != null}
                  onCheckedChange={(checked) =>
                    onToggleActive(bill, Boolean(checked))
                  }
                  aria-label={`${bill.isActive ? "Pause tracking" : "Resume tracking"} ${bill.name}`}
                />
                <span className="text-xs whitespace-nowrap text-text-secondary">
                  {bill.isActive ? "Tracking on" : "Tracking paused"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {payButton(bill)}
                {menu(bill)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
