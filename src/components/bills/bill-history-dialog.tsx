"use client";

import { Alert } from "@pongpakbn/ui";
import { HistoryIcon } from "@pongpakbn/icons";
// Payment history of one bill: the expenses recorded by "Mark paid"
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
          setLoad({ state: "error", message: "Could not load the payment history. Please try again" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [bill.id, demo]);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Payment history</DialogTitle>
          <DialogDescription>
            {bill.name} · payments recorded with &quot;Mark paid&quot; on the web, newest first
          </DialogDescription>
        </DialogHeader>

        {load.state === "loading" ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : load.state === "error" ? (
          <Alert role="alert" tone="danger" title={load.message} />
        ) : load.payments.length === 0 ? (
          <EmptyState size="sm" icon={<HistoryIcon className="size-6" aria-hidden="true" />} title="No payments recorded for this bill yet" description="Payments appear here once you record them" />
        ) : (
          <ul className="divide-y">
            {load.payments.map((payment) => (
              <li
                key={payment.expenseId}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {payment.dueDate ? `Due ${formatDate(payment.dueDate)}` : "No due date"}
                  </p>
                  <p className="text-xs text-text-secondary">
                    Paid on {formatDate(payment.paidOn)} · {formatSource(payment.source)}
                    {payment.status === "cancelled" ? " · Cancelled" : ""}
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
