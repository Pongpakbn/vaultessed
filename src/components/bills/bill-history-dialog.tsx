"use client";

import { HistoryIcon } from "@pongpakbn/icons";
// Payment history of one bill: the expenses recorded by "บันทึกจ่าย"
// (web or dashboard), newest first. Loads when opened.

import { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { getBillPayments, type BillPayment } from "@/lib/data/recurring-bills";
import { formatCurrency, formatDate, formatSource } from "@/lib/format";
import type { RecurringBill } from "@/types/finance";

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; payments: BillPayment[] };

export function BillHistoryDialog({
  bill,
  demo,
  onOpenChange,
}: {
  bill: RecurringBill;
  /** Demo data has no recorded payments to show. */
  demo: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [load, setLoad] = useState<Load>(
    demo ? { state: "ready", payments: [] } : { state: "loading" }
  );

  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    getBillPayments(bill.id)
      .then((payments) => {
        if (!cancelled) setLoad({ state: "ready", payments });
      })
      .catch(() => {
        if (!cancelled) {
          setLoad({ state: "error", message: "โหลดประวัติการจ่ายไม่สำเร็จ กรุณาลองใหม่" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [bill.id, demo]);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ประวัติการจ่าย: {bill.name}</DialogTitle>
          <DialogDescription>
            รายการที่บันทึกด้วยปุ่ม &quot;บันทึกจ่าย&quot; บนเว็บ ล่าสุดอยู่บนสุด
          </DialogDescription>
        </DialogHeader>

        {load.state === "loading" ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : load.state === "error" ? (
          <p role="alert" className="text-sm text-feedback-danger-foreground">{load.message}</p>
        ) : load.payments.length === 0 ? (
          <EmptyState size="sm" icon={<HistoryIcon className="size-6" aria-hidden="true" />} title="ยังไม่มีการบันทึกจ่ายบิลนี้" description="เมื่อบันทึกจ่าย รายการจะแสดงที่นี่" />
        ) : (
          <ul className="divide-y">
            {load.payments.map((payment) => (
              <li
                key={payment.expenseId}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {payment.dueDate ? `งวด ${formatDate(payment.dueDate)}` : "ไม่ระบุงวด"}
                  </p>
                  <p className="text-xs text-text-secondary">
                    จ่ายเมื่อ {formatDate(payment.paidOn)} · {formatSource(payment.source)}
                    {payment.status === "cancelled" ? " · ยกเลิกแล้ว" : ""}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatCurrency(payment.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
