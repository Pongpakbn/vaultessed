import { CalendarClockIcon } from "@pongpakbn/icons";
import { SectionCard, SectionCardLink } from "@pongpakbn/ui";
import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import type { CardDueRow } from "@/lib/card-statement";
import type { UpcomingBill } from "@/lib/finance-calc";
import { formatCurrency, formatDate, formatDueIn } from "@/lib/format";
import { billDueTone } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

/** Active bills sorted by their next unpaid due date. */
export function UpcomingBills({
  bills,
  cardRows = [],
  onPay,
  className,
  description,
}: {
  bills: UpcomingBill[];
  /** Credit cards that still owe this cycle and have no bill of their own. */
  cardRows?: CardDueRow[];
  /** One line under the title, e.g. the total due in the next 14 days. */
  description?: React.ReactNode;
  /** Records this occurrence as paid; omitted in demo mode. */
  onPay?: (bill: UpcomingBill) => void;
  className?: string;
}) {
  const hasBills = bills.length > 0 || cardRows.length > 0;

  return (
    <SectionCard title="บิลที่ใกล้ถึงกำหนด" description={description} className={cn("h-full", className)} action={hasBills ? <SectionCardLink as={Link} href="/bills" /> : undefined}>
        {hasBills ? (
          <ul className="divide-y">
            {cardRows.map(row => <li key={row.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">ยอดบัตร {row.name}</p>
                <p className="mt-0.5 text-xs text-text-secondary">ครบกำหนด {formatDate(row.dueDate)} · ยอดคงค้างรอบนี้</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-semibold tabular-nums">{formatCurrency(row.amount)}</span>
                <StatusBadge tone={billDueTone(row.daysUntil)}>{formatDueIn(row.daysUntil)}</StatusBadge>
              </div>
            </li>)}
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
            size="sm"
            icon={<CalendarClockIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="ไม่มีบิลที่กำลังจะถึงกำหนด"
            description="บิลประจำที่เปิดติดตามจะแสดงที่นี่"
          />
        )}
    </SectionCard>
  );
}
