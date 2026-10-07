import Link from "next/link";
import { ArrowRight, CalendarClock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import type { UpcomingBill } from "@/lib/finance-calc";
import { formatCurrency, formatDate, formatDueIn } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Due label: "ครบกำหนดวันนี้", "พรุ่งนี้", or "อีก X วัน". */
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
            className="flex items-center gap-1 text-sm text-primary hover:underline"
          >
            ดูทั้งหมด
            <ArrowRight className="size-3.5" />
          </Link>
        ) : null}
      </CardHeader>
      <CardContent>
        {hasBills ? (
          <ul className="divide-y">
            {bills.map((bill) => {
              const urgent = bill.daysUntil <= 3;
              const overdue = bill.daysUntil < 0;
              return (
                <li
                  key={bill.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{bill.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      ครบกำหนด {formatDate(bill.nextDueDate)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatCurrency(bill.amount)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          overdue
                            ? "border-destructive/40 bg-destructive/10 text-destructive"
                            : urgent && "border-warning/40 bg-warning-soft text-warning-strong"
                        )}
                      >
                        {formatDueIn(bill.daysUntil)}
                      </Badge>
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
            icon={<CalendarClock className="size-8 text-muted-foreground/60" />}
            title="ไม่มีบิลที่กำลังจะถึงกำหนด"
            description="บิลประจำที่เปิดใช้งานจะแสดงที่นี่"
          />
        )}
      </CardContent>
    </Card>
  );
}
