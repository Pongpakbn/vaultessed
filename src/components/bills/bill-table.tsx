"use client";

import { RowActions } from "@/components/shared/row-actions";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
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
import { billDueTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";
import type { RecurringBill } from "@/types/finance";

/** "ถัดไป <date>", with a due-soon or overdue pill in front when the
 *  date is close or past. */
function NextDue({ bill, now }: { bill: RecurringBill; now: Date }) {
  if (!bill.isActive) return <>พักติดตาม · ไม่แจ้งเตือนและไม่กันเงิน</>;
  const due = nextDueDateISO(bill, now);
  const daysUntil = daysBetweenISO(toBangkokISODate(now), due);
  const tone = billDueTone(daysUntil);
  if (tone === "neutral") return <>ถัดไป {formatDate(due)}</>;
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
  togglingId,
  onEdit,
  onDelete,
  onToggleActive,
  onPay,
  onHistory,
}: {
  bills: RecurringBill[];
  now: Date;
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
  const payButton = (bill: RecurringBill) =>
    bill.isActive ? (
      <Button
        variant="outline"
        size="sm"
        onClick={() => onPay(bill, nextDueDateISO(bill, now))}
        aria-label={`บันทึกจ่ายบิล ${bill.name} งวด ${formatDate(nextDueDateISO(bill, now))}`}
      >
        บันทึกจ่าย
      </Button>
    ) : null;
  const historyButton = (bill: RecurringBill) => (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => onHistory(bill)}
      aria-label={`ประวัติการจ่ายบิล ${bill.name}`}
    >
      ประวัติ
    </Button>
  );

  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ชื่อบิล</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>วันที่ครบกำหนด</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead>เปิดใช้งาน</TableHead>
              <TableHead className="w-64 text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.map((bill) => (
              <TableRow
                key={bill.id}
                className={cn(!bill.isActive && "opacity-60")}
              >
                <TableCell className="font-medium">{bill.name}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {formatCurrency(bill.amount)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatBillSchedule(bill)}
                  <span className="block text-xs text-muted-foreground">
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
                    aria-label={`${bill.isActive ? "ปิด" : "เปิด"}ใช้งานบิล ${bill.name}`}
                  />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    {payButton(bill)}
                    {historyButton(bill)}
                    <RowActions
                      onEdit={() => onEdit(bill)}
                      onDelete={() => onDelete(bill)}
                      editLabel={`แก้ไขบิล ${bill.name}`}
                      deleteLabel={`ลบบิล ${bill.name}`}
                      className="justify-end"
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y md:hidden">
        {bills.map((bill) => (
          <li
            key={bill.id}
            className={cn("p-4", !bill.isActive && "opacity-60")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{bill.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatBillSchedule(bill)} · {formatCategory(bill.category)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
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
                  aria-label={`${bill.isActive ? "ปิด" : "เปิด"}ใช้งานบิล ${bill.name}`}
                />
                <span className="text-xs whitespace-nowrap text-muted-foreground">
                  {bill.isActive ? "เปิดใช้งาน" : "ปิดใช้งาน"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {payButton(bill)}
                {historyButton(bill)}
                <RowActions
                  onEdit={() => onEdit(bill)}
                  onDelete={() => onDelete(bill)}
                  editLabel={`แก้ไขบิล ${bill.name}`}
                  deleteLabel={`ลบบิล ${bill.name}`}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
