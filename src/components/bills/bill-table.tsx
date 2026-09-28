"use client";

import { Pencil, Trash2 } from "lucide-react";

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
import { nextDueDateISO } from "@/lib/finance-calc";
import { formatCategory, formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RecurringBill } from "@/types/finance";

/** dueDay rendered as a friendly recurring label. */
function dueDayLabel(dueDay: number): string {
  return `วันที่ ${dueDay} ของทุกเดือน`;
}

/**
 * Recurring bill list — a full table on desktop and stacked cards on
 * mobile, with an inline active toggle plus edit/delete per row.
 */
export function BillTable({
  bills,
  now,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  bills: RecurringBill[];
  now: Date;
  onEdit: (bill: RecurringBill) => void;
  onDelete: (bill: RecurringBill) => void;
  onToggleActive: (bill: RecurringBill, isActive: boolean) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ชื่อบิล</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>วันที่ครบกำหนด</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead>เปิดใช้งาน</TableHead>
              <TableHead className="w-[96px] text-right">จัดการ</TableHead>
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
                  {dueDayLabel(bill.dueDay)}
                  <span className="block text-xs text-muted-foreground">
                    ถัดไป {formatDate(nextDueDateISO(bill, now))}
                  </span>
                </TableCell>
                <TableCell>{formatCategory(bill.category)}</TableCell>
                <TableCell>
                  <Switch
                    checked={bill.isActive}
                    onCheckedChange={(checked) =>
                      onToggleActive(bill, Boolean(checked))
                    }
                    aria-label={`${bill.isActive ? "ปิด" : "เปิด"}ใช้งานบิล ${bill.name}`}
                  />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onEdit(bill)}
                      aria-label={`แก้ไขบิล ${bill.name}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => onDelete(bill)}
                      aria-label={`ลบบิล ${bill.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-3 md:hidden">
        {bills.map((bill) => (
          <li
            key={bill.id}
            className={cn("rounded-lg border p-3", !bill.isActive && "opacity-60")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{bill.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {dueDayLabel(bill.dueDay)} · {formatCategory(bill.category)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  ถัดไป {formatDate(nextDueDateISO(bill, now))}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatCurrency(bill.amount)}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Switch
                  checked={bill.isActive}
                  onCheckedChange={(checked) =>
                    onToggleActive(bill, Boolean(checked))
                  }
                  aria-label={`${bill.isActive ? "ปิด" : "เปิด"}ใช้งานบิล ${bill.name}`}
                />
                <span className="text-xs text-muted-foreground">
                  {bill.isActive ? "เปิดใช้งาน" : "ปิดใช้งาน"}
                </span>
              </div>
              <span className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onEdit(bill)}
                  aria-label={`แก้ไขบิล ${bill.name}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  onClick={() => onDelete(bill)}
                  aria-label={`ลบบิล ${bill.name}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
