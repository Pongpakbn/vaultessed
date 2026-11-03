import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import Image from "next/image";

import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { MonthFlow } from "@/lib/data/dashboard-core";
import { formatCurrency, formatMonthChange, monthChangeDirection } from "@/lib/format";
import { cn } from "@/lib/utils";


/** The context line of an income or expense card: the percent change
 *  against the month before, with an arrow so color is never the only
 *  signal. goodWhen says which direction is good news for this figure. */
function MonthChange({
  flow,
  goodWhen,
}: {
  flow: MonthFlow | null;
  goodWhen: "up" | "down";
}) {
  const ratio = flow?.changeRatio ?? null;
  const direction = monthChangeDirection(ratio);
  const Icon =
    direction === "up" ? TrendingUp : direction === "down" ? TrendingDown : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 tabular-nums",
        direction === null || direction === "flat"
          ? "text-muted-foreground"
          : direction === goodWhen
            ? "text-success-strong"
            : "text-danger-strong"
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {formatMonthChange(ratio)}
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
  subtitle: React.ReactNode;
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
      <CardContent className="flex items-center gap-4">
        <Image
          src={icon}
          alt=""
          width={72}
          height={72}
          unoptimized
          className="size-[72px] shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm", !hero && "text-muted-foreground")}>
            {label}
            {mock && !loading ? (
              <StatusBadge tone="warning" className="ml-1.5 align-middle">
                ตัวอย่าง
              </StatusBadge>
            ) : null}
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

/**
 * Month overview: the hero "คงเหลือจากรายการที่บันทึก" (income −
 * confirmed expense of the selected month, deliberately not called a
 * bank balance), then the month's income and expense with their percent change
 * against the month before.
 */
export function SummaryCards({
  monthIncome,
  monthExpense,
  monthGrossExpense,
  monthRefund = 0,
  monthBalance,
  incomeFlow,
  expenseFlow,
  periodLabel,
  mock = false,
  loading = false,
}: {
  monthIncome: number;
  monthExpense: number;
  monthGrossExpense?: number;
  monthRefund?: number;
  monthBalance: number;
  incomeFlow: MonthFlow | null;
  expenseFlow: MonthFlow | null;
  periodLabel?: string;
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
        label={periodLabel ? `รายรับ · ${periodLabel}` : "รายรับเดือนนี้"}
        amount={monthIncome}
        subtitle={<MonthChange flow={incomeFlow} goodWhen="up" />}
        icon="/icons/money.webp"
        mock={mock}
        loading={loading}
      />
      <StatCard
        label={monthRefund > 0 ? `รายจ่ายสุทธิ${periodLabel ? ` · ${periodLabel}` : "เดือนนี้"}` : periodLabel ? `รายจ่าย · ${periodLabel}` : "รายจ่ายเดือนนี้"}
        amount={monthExpense}
        subtitle={monthRefund > 0 ? `จ่ายจริง ${formatCurrency(monthGrossExpense ?? monthExpense + monthRefund)} − เงินคืน ${formatCurrency(monthRefund)}` : <MonthChange flow={expenseFlow} goodWhen="down" />}
        icon="/icons/money-wings.webp"
        mock={mock}
        loading={loading}
      />
    </div>
  );
}
