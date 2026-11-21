
import { CardsIcon, MinusIcon } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon, TrendingDownIcon, TrendingUpIcon } from "@/components/shared/app-icons";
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
    direction === "up" ? TrendingUpIcon : direction === "down" ? TrendingDownIcon : MinusIcon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 tabular-nums",
        direction === null || direction === "flat"
          ? "text-text-secondary"
          : direction === goodWhen
            ? "text-feedback-success-foreground"
            : "text-feedback-danger-foreground"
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
  hero = false,
  icon,
  mock,
  loading,
}: {
  label: string;
  amount: number;
  subtitle: React.ReactNode;
  icon: React.ReactNode;
  className?: string;
  hero?: boolean;
  mock: boolean;
  loading: boolean;
}) {
  const skeletonTone = hero ? "bg-text-inverse/20" : undefined;
  return (
    <Card
      data-hero-card={hero ? "" : undefined}
      className={cn(
        "h-full",
        className,
        hero && "border-transparent bg-surface-inverse text-text-inverse"
      )}
    >
      <CardContent className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className={cn("flex flex-wrap items-center gap-2 text-sm", hero ? "text-text-inverse/70" : "text-text-secondary")}>
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-container-sm [&_svg]:size-4", hero ? "bg-text-inverse/10" : "bg-background-subtle text-text-primary")} aria-hidden="true">{icon}</span>
            {label}
            {mock && !loading ? (
              <StatusBadge tone="warning" className="ml-1.5 align-middle">
                ตัวอย่าง
              </StatusBadge>
            ) : null}
          </p>
          <div className="text-heading-lg tabular-nums">
            {loading ? (
              <Skeleton className={cn("inline-block h-[0.8em] w-36 align-middle", skeletonTone)} />
            ) : (
              formatCurrency(amount)
            )}
          </div>
          <div className={cn("text-xs", hero ? "text-text-inverse/70" : "text-text-secondary")}>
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
        icon={<CardsIcon />}
        mock={mock}
        loading={loading}
      />
      <StatCard
        label={periodLabel ? `รายรับ · ${periodLabel}` : "รายรับเดือนนี้"}
        amount={monthIncome}
        subtitle={<MonthChange flow={incomeFlow} goodWhen="up" />}
        icon={<ArrowDownLeftIcon />}
        mock={mock}
        loading={loading}
      />
      <StatCard
        label={monthRefund > 0 ? `รายจ่ายสุทธิ${periodLabel ? ` · ${periodLabel}` : "เดือนนี้"}` : periodLabel ? `รายจ่าย · ${periodLabel}` : "รายจ่ายเดือนนี้"}
        amount={monthExpense}
        subtitle={monthRefund > 0 ? `จ่ายจริง ${formatCurrency(monthGrossExpense ?? monthExpense + monthRefund)} − เงินคืน ${formatCurrency(monthRefund)}` : <MonthChange flow={expenseFlow} goodWhen="down" />}
        icon={<ArrowUpRightIcon />}
        mock={mock}
        loading={loading}
      />
    </div>
  );
}
