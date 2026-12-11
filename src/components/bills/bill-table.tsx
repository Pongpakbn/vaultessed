"use client";

import { EditIcon, HistoryIcon, TrashIcon } from "@pongpakbn/icons";
import { ActionMenu } from "@pongpakbn/ui";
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
  /** `keepSpace`: a paused bill's table row keeps an invisible button's width, so every row's "…" lines up. */
  const payButton = (bill: RecurringBill, keepSpace = false) =>
    bill.isActive ? (
      <Button
        variant="outline"
        size="sm"
        onClick={() => onPay(bill, nextDueDateISO(bill, now))}
        aria-label={`บันทึกจ่ายบิล ${bill.name} งวด ${formatDate(nextDueDateISO(bill, now))}`}
      >
        บันทึกจ่าย
      </Button>
    ) : keepSpace ? (
      <span aria-hidden="true" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "invisible")}>บันทึกจ่าย</span>
    ) : null;
  const menu = (bill: RecurringBill) => (
    <ActionMenu
      label={`ตัวเลือกของบิล ${bill.name}`}
      items={[
        { label: "ประวัติการจ่าย", icon: <HistoryIcon />, onSelect: () => onHistory(bill) },
        { label: "แก้ไขบิล", icon: <EditIcon />, onSelect: () => onEdit(bill) },
        { label: "ลบบิล", icon: <TrashIcon />, destructive: true, onSelect: () => onDelete(bill) },
      ]}
    />
  );

  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block">
        <Table caption="รายการบิล">
          <TableHeader>
            <TableRow>
              <TableHead>ชื่อบิล</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>วันที่ครบกำหนด</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead>ติดตาม</TableHead>
              <TableHead className="w-40 text-right"><span className="sr-only">จัดการ</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.map((bill) => (
              <TableRow
                key={bill.id}
                className={cn(!bill.isActive && "[&>td]:text-text-secondary")}
              >
                <TableCell className="font-medium">{bill.name}{bill.cardAccountId ? <span className="block text-xs font-normal text-text-secondary">ค่าบัตรเครดิต จ่ายด้วยเงินโอนเข้าบัตร</span> : null}</TableCell>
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
                    aria-label={`${bill.isActive ? "พักติดตาม" : "เปิดติดตาม"}บิล ${bill.name}`}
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
      <ul className="divide-y md:hidden">
        {bills.map((bill) => (
          <li
            key={bill.id}
            className={cn("p-4", !bill.isActive && "text-text-secondary")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{bill.name}</p>
                {bill.cardAccountId ? <p className="mt-0.5 text-xs text-text-secondary">ค่าบัตรเครดิต จ่ายด้วยเงินโอนเข้าบัตร</p> : null}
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
                  aria-label={`${bill.isActive ? "พักติดตาม" : "เปิดติดตาม"}บิล ${bill.name}`}
                />
                <span className="text-xs whitespace-nowrap text-text-secondary">
                  {bill.isActive ? "เปิดติดตาม" : "พักติดตาม"}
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
