
import { CardsIcon, MinusIcon } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon, TrendingDownIcon, TrendingUpIcon } from "@/components/shared/app-icons";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { StatusBadge } from "@/components/shared/status-badge";
import { StatCard as SharedStatCard, StatGrid } from "@/components/shared/stat-card";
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

/** Thin wrapper: the app's one StatCard (components/shared/stat-card) with this view's money format and
 *  "Sample" badge, so Reports, Overview and Bills share the same card. */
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
  return (
    <SharedStatCard
      className={cn("h-full", className)}
      tone={hero ? "inverse" : "default"}
      icon={icon}
      label={label}
      badge={mock && !loading ? <StatusBadge tone="warning">Sample</StatusBadge> : undefined}
      value={<RollingCounter value={amount} />}
      hint={subtitle}
      loading={loading}
    />
  );
}

/**
 * Month overview: the hero "Net" (income − confirmed expense of the
 * selected month; called net, never a balance, so it is not mistaken for the
 * money in the accounts or the dashboard's "Safe to spend"), then the month's income and expense with their percent change
 * against the month before.
 */
export function SummaryCards({
  monthIncome,
  monthExpense,
  monthGrossExpense,
  monthRefund = 0,
  monthBalance,
  savingsRate,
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
  savingsRate?: number | null;
  incomeFlow: MonthFlow | null;
  expenseFlow: MonthFlow | null;
  periodLabel?: string;
  mock?: boolean;
  loading?: boolean;
}) {
  return (
    <StatGrid label="This month’s summary" className="sm:grid-cols-2 xl:grid-cols-3">
      <StatCard
        hero
        className="sm:col-span-2 xl:col-span-1"
        label={periodLabel ? `Net · ${periodLabel}` : "Net this month"}
        amount={monthBalance}
        subtitle={savingsRate != null ? `${savingsRate.toFixed(1)}% of income saved · income − expenses` : "Income − expenses · not your actual account balance"}
        icon={<CardsIcon />}
        mock={mock}
        loading={loading}
      />
      <StatCard
        label={periodLabel ? `Income · ${periodLabel}` : "Income this month"}
        amount={monthIncome}
        subtitle={<MonthChange flow={incomeFlow} goodWhen="up" />}
        icon={<ArrowDownLeftIcon />}
        mock={mock}
        loading={loading}
      />
      <StatCard
        label={monthRefund > 0 ? `Net expenses${periodLabel ? ` · ${periodLabel}` : " this month"}` : periodLabel ? `Expenses · ${periodLabel}` : "Expenses this month"}
        amount={monthExpense}
        subtitle={monthRefund > 0 ? `${formatCurrency(monthGrossExpense ?? monthExpense + monthRefund)} paid − ${formatCurrency(monthRefund)} refunded` : <MonthChange flow={expenseFlow} goodWhen="down" />}
        icon={<ArrowUpRightIcon />}
        mock={mock}
        loading={loading}
      />
    </StatGrid>
  );
}
