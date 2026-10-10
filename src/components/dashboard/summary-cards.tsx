import Image from "next/image";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { MonthFlow } from "@/lib/data/dashboard-core";
import { formatCurrency, formatMonthChange } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Tiny tag marking a number computed from demo (mock) data. */
function MockTag({ hero }: { hero: boolean }) {
  return (
    <span
      className={cn(
        "ml-1.5 rounded-xs px-1.5 py-0.5 align-middle text-label-xs",
        hero
          ? "bg-primary-foreground/15"
          : "bg-warning-soft text-warning-strong"
      )}
    >
      ตัวอย่าง
    </span>
  );
}

/** The same anatomy for all three cards (illustration, label, figure,
 *  one context line) so they line up; only the hero is filled. Loading
 *  swaps text for skeletons inside the same lines, so nothing moves. */
function StatCard({
  className,
  label,
  amount,
  subtitle,
  icon,
  hero = false,
  mock,
  loading,
}: {
  label: string;
  amount: number;
  subtitle: string;
  icon: string;
  className?: string;
  hero?: boolean;
  mock: boolean;
  loading: boolean;
}) {
  const skeletonTone = hero ? "bg-primary-foreground/20" : undefined;
  return (
    <Card
      className={cn(
        "h-full",
        className,
        hero && "bg-primary text-primary-foreground shadow-emphasis ring-0"
      )}
    >
      <CardContent className="flex items-start gap-4">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-xl",
            hero ? "bg-primary-foreground/15" : "bg-muted"
          )}
        >
          <Image src={icon} alt="" width={36} height={36} unoptimized />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm", !hero && "text-muted-foreground")}>
            {label}
            {mock && !loading ? <MockTag hero={hero} /> : null}
          </p>
          <div className="text-h3 tabular-nums">
            {loading ? (
              <Skeleton className={cn("inline-block h-[0.8em] w-36 align-middle", skeletonTone)} />
            ) : (
              formatCurrency(amount)
            )}
          </div>
          <div className={cn("text-xs", !hero && "text-muted-foreground")}>
            {loading ? (
              <Skeleton className={cn("inline-block h-[1em] w-44 align-middle", skeletonTone)} />
            ) : (
              subtitle
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const flowLine = (flow: MonthFlow | null) =>
  flow
    ? `${flow.entryCount.toLocaleString("en-US")} รายการ · ${formatMonthChange(flow.changeRatio)}`
    : "";

/**
 * Month overview: the hero "คงเหลือจากรายการที่บันทึก" (income −
 * confirmed expense of the selected month, deliberately not called a
 * bank balance), then the month's income and expense with their entry
 * counts and change against the month before.
 */
export function SummaryCards({
  monthIncome,
  monthExpense,
  monthBalance,
  incomeFlow,
  expenseFlow,
  mock = false,
  loading = false,
}: {
  monthIncome: number;
  monthExpense: number;
  monthBalance: number;
  incomeFlow: MonthFlow | null;
  expenseFlow: MonthFlow | null;
  mock?: boolean;
  loading?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
      <StatCard
        hero
        className="sm:col-span-2 xl:col-span-1"
        label="คงเหลือจากรายการที่บันทึก"
        amount={monthBalance}
        subtitle="รายรับ − รายจ่าย · ไม่ใช่ยอดในบัญชีจริง"
        icon="/icons/money-bag.webp"
        mock={mock}
        loading={loading}
      />
      <StatCard
        label="รายรับเดือนนี้"
        amount={monthIncome}
        subtitle={flowLine(incomeFlow)}
        icon="/icons/money.webp"
        mock={mock}
        loading={loading}
      />
      <StatCard
        label="รายจ่ายเดือนนี้"
        amount={monthExpense}
        subtitle={flowLine(expenseFlow)}
        icon="/icons/money-wings.webp"
        mock={mock}
        loading={loading}
      />
    </div>
  );
}
