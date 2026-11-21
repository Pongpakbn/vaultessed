import { ArrowRightIcon, CalendarClockIcon } from "@pongpakbn/icons";
import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import type { UpcomingBill } from "@/lib/finance-calc";
import { formatCurrency, formatDate, formatDueIn } from "@/lib/format";
import { billDueTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

/** Active bills sorted by their next unpaid due date. */
export function UpcomingBills({
  bills,
  onPay,
  className,
}: {
  bills: UpcomingBill[];
  /** Records this occurrence as paid; omitted in demo mode. */
  onPay?: (bill: UpcomingBill) => void;
  className?: string;
}) {
  const hasBills = bills.length > 0;

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>บิลที่ใกล้ถึงกำหนด</CardTitle>
        {hasBills ? (
          <Link
            href="/bills"
            className="flex min-h-10 items-center gap-1 text-sm text-text-link hover:underline"
          >
            ดูทั้งหมด
            <ArrowRightIcon className="size-3.5" />
          </Link>
        ) : null}
      </CardHeader>
      <CardContent>
        {hasBills ? (
          <ul className="divide-y">
            {bills.map((bill) => {
              return (
                <li
                  key={bill.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{bill.name}</p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      ครบกำหนด {formatDate(bill.nextDueDate)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatCurrency(bill.amount)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge tone={billDueTone(bill.daysUntil)}>
                        {formatDueIn(bill.daysUntil)}
                      </StatusBadge>
                      {onPay ? (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => onPay(bill)}
                          aria-label={`บันทึกว่าจ่ายบิล ${bill.name} แล้ว`}
                        >
                          บันทึกจ่าย
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={<CalendarClockIcon className="size-8 text-text-secondary/60" />}
            title="ไม่มีบิลที่กำลังจะถึงกำหนด"
            description="บิลประจำที่เปิดใช้งานจะแสดงที่นี่"
          />
        )}
      </CardContent>
    </Card>
  );
}
