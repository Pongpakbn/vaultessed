"use client";

// Dashboard — 100% real data for the signed-in user via
// @/lib/data/dashboard (one fetch per table, RLS-scoped). A month
// selector drives monthly reports, including daily trend and cash flow.
// Today's safe-to-spend and upcoming bills live on the recording screen.
// While this source uses the demo dataset, the banner says so
// — real and mock are never silently blended.

import { Alert } from "@pongpakbn/ui";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { cn } from "@/lib/utils";
import { useDemoMode } from "@/components/layout/demo-mode";
import { DownloadIcon, RefreshCwIcon, SignalIcon } from "@pongpakbn/icons";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { MonthlyLeftoverTable } from "@/components/charts/monthly-leftover-table";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";

import { SummaryCards } from "@/components/dashboard/summary-cards";
import { ContextMeter } from "@/components/shared/context-meter";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { PageHeader } from "@/components/layout/page-header";
import {
  CAN_FALLBACK_TO_DASHBOARD_MOCK,
  useDashboardSource,
} from "@/hooks/use-dashboard-source";
import { Button, buttonVariants } from "@/components/ui/button";
import { downloadCsv, expensesCsv, incomesCsv } from "@/lib/csv-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageSkeleton, WidgetSkeleton } from "@/components/skeletons/page-skeleton";
import { useAuth } from "@/components/providers/auth-provider";
import {
  cashFlowSeries,
  dailyExpenseSeries,
  monthlySeries,
  reportDateForMonth,
  monthOpeningBalance,
  openingBalanceBefore,
  recentMonthOptions,
  toBangkokISODate,
} from "@/lib/finance-calc";
import { formatCurrency, formatMonthLabel } from "@/lib/format";
import { chartEndBalance } from "@/lib/finance/safe-to-spend";
import { calculateNetWorth, calculateSavingsRate } from "@/lib/finance/net-worth";
import { summarizeMonth } from "@/lib/data/dashboard-core";
import { currentCycleMonthStart, cyclePeriodLabel, effectiveCycleDateForIncome, formatCycleRangeLabel, isDateInCycle, isIncomeInCycle, monthToOpen } from "@/lib/payday-cycle";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { useAccountScope } from "@/hooks/use-account-scope";
import { AccountFilter } from "@/components/shared/account-filter";
import { effectiveAccountBalance } from "@/lib/account-activity";
import { ACCOUNT_FILTER_NONE, matchesAccountFilter, sortAccounts } from "@/lib/account-kinds";
import { plural } from "@/lib/plural";

// recharts is the heaviest dependency in the app — each chart loads in
// its own lazily-fetched chunk with the widget skeleton (same grid
// span as its final position) as placeholder, keeping the library out
// of the dashboard's initial bundle.
const MonthlyIncomeExpenseChart = dynamic(
  () =>
    import("@/components/charts/MonthlyIncomeExpenseChart").then(
      (m) => m.MonthlyIncomeExpenseChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="lg:col-span-7" /> }
);
const ExpenseByCategoryChart = dynamic(
  () =>
    import("@/components/charts/ExpenseByCategoryChart").then(
      (m) => m.ExpenseByCategoryChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="lg:col-span-5" /> }
);
const DailyExpenseTrendChart = dynamic(
  () =>
    import("@/components/charts/DailyExpenseTrendChart").then(
      (m) => m.DailyExpenseTrendChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="lg:col-span-6" /> }
);
const CashFlowChart = dynamic(
  () =>
    import("@/components/charts/CashFlowChart").then((m) => m.CashFlowChart),
  { ssr: false, loading: () => <WidgetSkeleton className="lg:col-span-6" /> }
);
/** Placeholder card shown while a widget's data loads. */
/** Slim note shown instead of a chart whose data is not there yet —
 *  an honest hint beats an empty plot area. */
/** A chart slot with nothing to draw yet: say why and, when there is one, what to do next. */
function SparseChartNote({
  className,
  title,
  description,
  action,
}: {
  className?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className={cn("h-full", className)}>
      <CardContent className="flex flex-1 items-center justify-center py-8">
        <EmptyState size="sm" icon={<SignalIcon className="size-6" />} title={title} description={description} action={action} />
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const {
    mode,
    status,
    monthStart,
    switchMonth,
    data,
    lastLoadedAt,
    refreshing,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useDashboardSource();
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);
  const now = useMemo(() => new Date(), []);
  const months = useMemo(() => recentMonthOptions(), []);
  const incomeDay = data?.financialSettings?.incomeDay ?? null;
  const currentCycleStart = useMemo(
    () => currentCycleMonthStart(toBangkokISODate(now), incomeDay),
    [now, incomeDay]
  );
  const cycle = data?.cycle ?? null;
  // Older months were imported and this one is empty: open the newest month that has anything, until a month is chosen.
  // Decided while rendering, from rows this load already brought (it covers every month in the picker), so the empty
  // month is never drawn first.
  const [monthChosen, setMonthChosen] = useState(false);
  const [movedTo, setMovedTo] = useState<string | null>(null);
  const nothingThisMonth = mode === "real" && status === "ready" && !!data && data.monthlyIncome === 0 && data.monthlyExpense === 0 && monthStart === currentCycleStart;
  const newestMonth = nothingThisMonth && !monthChosen
    ? monthToOpen([...data.expenses.map(e => e.expenseDate), ...data.incomes.map(i => effectiveCycleDateForIncome(i, incomeDay))], currentCycleStart, months, incomeDay)
    : null;
  // "all" means older than the picker offers: there is no month to open here.
  if (newestMonth && newestMonth !== "all") {
    setMonthChosen(true);
    setMovedTo(formatMonthLabel(newestMonth.slice(0, 7)));
    switchMonth(newestMonth);
  }

  // Account scope (the account filter beside the month, ?account=): the month figures and charts below follow it; budgets are not on this page (see the dashboard and /budgets).
  const { accounts: allAccounts } = useEntryAccounts(true);
  const [accountFilter, setAccountFilter] = useAccountScope();
  const filterAccount = allAccounts.find(a => a.id === accountFilter) ?? null;
  const filtering = accountFilter !== "all" && (accountFilter === ACCOUNT_FILTER_NONE || !!filterAccount);
  const scopedExpenses = useMemo(() => filtering ? (data?.expenses ?? []).filter(e => matchesAccountFilter(e, accountFilter)) : data?.expenses ?? [], [data?.expenses, filtering, accountFilter]);
  const scopedIncomes = useMemo(() => filtering ? (data?.incomes ?? []).filter(i => matchesAccountFilter(i, accountFilter)) : data?.incomes ?? [], [data?.incomes, filtering, accountFilter]);
  // The month on screen, for the chosen account: expenses first, then incomes (two files, same month in the name).
  function exportMonthCsv() {
    const month = monthStart.slice(0, 7);
    // The same dates as the figures on screen: the payday cycle, or the calendar month when no income day is set.
    downloadCsv(`report-expenses-${month}.csv`, expensesCsv(scopedExpenses.filter(e => !cycle || isDateInCycle(e.expenseDate, cycle))));
    downloadCsv(`report-incomes-${month}.csv`, incomesCsv(scopedIncomes.filter(i => !cycle || isIncomeInCycle(i, cycle, incomeDay))));
  }
  const summary = useMemo(() => filtering && data ? summarizeMonth(scopedExpenses, scopedIncomes, data.monthStart, data.financialSettings?.incomeDay ?? null) : null, [filtering, data, scopedExpenses, scopedIncomes]);
  const loading = status === "loading";
  const isDemoMode = mode === "mock";
  // Demo fallback for one source can only happen in development; the
  // tag marks whichever number then comes from mock data.
  // The page-level DemoBanner already says the whole page is sample data; no per-card badge.
  const mockTag = false;

  // Historical reports include the whole cycle/month; current reports stop today.
  const isCurrentMonth = monthStart === currentCycleStart;
  const reportDate = useMemo(
    () => reportDateForMonth(monthStart, now, incomeDay),
    [monthStart, now, incomeDay]
  );
  const periodLabel = cycle ? cyclePeriodLabel(cycle) : formatMonthLabel(monthStart.slice(0, 7));
  const dailyData = useMemo(
    () => dailyExpenseSeries(scopedExpenses, reportDate, incomeDay, monthStart),
    [scopedExpenses, reportDate, incomeDay, monthStart]
  );
  // Anchored to the live balance when Safe to Spend is set up, so the
  // last point is the real balance; otherwise the period starts at 0.
  // With one account chosen the last point is that account's own balance on the report's last day.
  const accountClosing = useMemo(
    () => filterAccount && data ? effectiveAccountBalance(filterAccount, data.expenses, data.incomes, data.transfers ?? [], toBangkokISODate(reportDate)) : null,
    [filterAccount, data, reportDate]
  );
  const liveBalance = !filtering && isCurrentMonth ? chartEndBalance(data?.safeToSpend) : null;
  const cashFlowData = useMemo(() => {
    const transferMoves = filterAccount
      ? (data?.transfers ?? []).flatMap(t => t.toAccountId === filterAccount.id ? [{ date: t.date, amount: t.amount }] : t.fromAccountId === filterAccount.id ? [{ date: t.date, amount: -t.amount }] : [])
      : [];
    const opening =
      filtering
        ? accountClosing === null
          ? 0
          : openingBalanceBefore(accountClosing, scopedIncomes, scopedExpenses, reportDate, transferMoves, incomeDay, monthStart)
        : liveBalance === null
          ? 0
          : monthOpeningBalance(liveBalance, scopedIncomes, scopedExpenses, reportDate, incomeDay, monthStart);
    return cashFlowSeries(opening, scopedIncomes, scopedExpenses, reportDate, transferMoves, incomeDay, monthStart);
  }, [scopedIncomes, scopedExpenses, liveBalance, reportDate, filtering, accountClosing, filterAccount, data?.transfers, incomeDay, monthStart]);
  const netWorth = useMemo(
    () => (data?.accounts?.length ? calculateNetWorth(data.accounts, data.expenses, data.incomes, data.transfers ?? [], data.installmentDues ?? [], toBangkokISODate(now)) : null),
    [data, now]
  );
  const savingsRate = calculateSavingsRate((summary ?? data)?.monthlyIncome ?? 0, (summary ?? data)?.monthlyExpense ?? 0);
  const [rangeMonths, setRangeMonths] = useState<"3" | "6" | "12">("12");
  // The selected month ends the trend window; later months are not shown.
  const selectedMonthKey = monthStart.slice(0, 7);
  const monthlyData = useMemo(
    () => monthlySeries(scopedIncomes, scopedExpenses, incomeDay).filter(point => point.monthKey <= selectedMonthKey).slice(-Number(rangeMonths)),
    [scopedIncomes, scopedExpenses, incomeDay, rangeMonths, selectedMonthKey]
  );
  const rangeLabel = monthlyData.length ? `${monthlyData[0].monthLabel} – ${monthlyData[monthlyData.length - 1].monthLabel}` : undefined;
  const trendRangeControl = <SegmentedControl label="Trend chart range" value={rangeMonths} onChange={setRangeMonths} options={[["3", "3 months"], ["6", "6 months"], ["12", "12 months"]] as const} />;

  // First load, with nothing to show yet: draw the same skeleton the route's loading.tsx did, so the
  // page does not change shape. A reload (month change, refresh, save) keeps the data and the page.
  if (loading && !data) return <PageSkeleton layout="reports" title="Reports" />;

  return (
    <>
      <PageHeader
        title="Reports"
        description={
          isDemoMode
            ? "Summary of recorded entries · sample data"
            : cycle ? `Cycle ${formatCycleRangeLabel(cycle)} · Pick a month to see your income, expenses and trends` : "Pick a month to see your income, expenses and trends"
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
        <Select
          value={monthStart}
          onValueChange={(value) => { setMonthChosen(true); switchMonth(String(value)); }}
          items={months.map((m) => ({
            value: m,
            label: formatMonthLabel(m.slice(0, 7)),
          }))}
        >
          <SelectTrigger className="w-36" aria-label="Report month">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {formatMonthLabel(m.slice(0, 7))}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {allAccounts.some(a => !a.archivedAt) ? <AccountFilter className="w-40 sm:w-52" accounts={sortAccounts(allAccounts)} value={accountFilter} onChange={setAccountFilter} /> : null}
        <Button variant="outline" disabled={loading || !data} onClick={exportMonthCsv}><DownloadIcon className="size-4" aria-hidden="true" />Export CSV</Button>
        {!isDemoMode ? <Button variant="outline" disabled={refreshing} onClick={retryLoad} aria-label="Refresh data"><RefreshCwIcon className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Refresh</span></Button> : null}
          </div>
        }
      />
      {movedTo ? <p role="status" className="text-sm text-text-secondary">Nothing recorded this month yet, so this opened on {movedTo}, the latest month with entries. Use the month picker to change it</p> : null}
      {/* Data source: demo → the shell's banner (useDemoMode above); real → when it was loaded */}
      {isDemoMode ? null : (
        <p className="mb-4 text-xs text-text-secondary">
          Expense totals count confirmed entries only{lastLoadedAt ? ` · Refreshed ${lastLoadedAt.toLocaleString("en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}` : ""}
        </p>
      )}

      {status === "error" ? (
        <Alert role="alert" tone="danger" className="mb-4" title={`Could not load the report: ${loadError}`} action={
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={retryLoad}>
              Try again
            </Button>
            {CAN_FALLBACK_TO_DASHBOARD_MOCK ? (
              <Button variant="ghost" size="sm" onClick={switchToMock}>
                Use sample data (Dev)
              </Button>
            ) : null}
          </div>
        } />
      ) : null}

      {status !== "error" ? (
        <div className="space-y-6">

          <SummaryCards
            monthIncome={(summary ?? data)?.monthlyIncome ?? 0}
            monthExpense={(summary ?? data)?.monthlyExpense ?? 0}
            monthGrossExpense={(summary ?? data)?.monthlyGrossExpense}
            monthRefund={(summary ?? data)?.monthlyRefund}
            monthBalance={(summary ?? data)?.monthlyBalance ?? 0}
            savingsRate={savingsRate}
            incomeFlow={(summary ?? data)?.incomeFlow ?? null}
            expenseFlow={(summary ?? data)?.expenseFlow ?? null}
            periodLabel={periodLabel}
            mock={mockTag}
            loading={loading}
          />

          {!loading && !filtering && netWorth && netWorth.accountCount > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Net worth</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid max-sm:divide-y sm:grid-cols-3 sm:divide-x">
                  <div className="space-y-1 py-3 first:pt-0 last:pb-0 sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0">
                    <dt className="text-xs text-text-secondary">Net (assets − debts)</dt>
                    <dd className="text-heading-sm font-semibold tabular-nums text-text-primary"><RollingCounter value={netWorth.netWorth} /></dd>
                    <p className="text-xs text-text-secondary">from {plural(netWorth.accountCount, "account")} with a balance set</p>
                  </div>
                  <div className="space-y-1 py-3 first:pt-0 last:pb-0 sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0">
                    <dt className="text-xs text-text-secondary">Total assets</dt>
                    <dd className="text-heading-sm font-semibold tabular-nums text-feedback-success-foreground">{formatCurrency(netWorth.assets)}</dd>
                    <p className="text-xs tabular-nums text-text-secondary">
                      Liquid {formatCurrency(netWorth.liquidAssets)}
                      {netWorth.savingsAndInvestments > 0 ? ` · Savings/investments ${formatCurrency(netWorth.savingsAndInvestments)}` : ""}
                    </p>
                  </div>
                  <div className="space-y-1 py-3 first:pt-0 last:pb-0 sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0">
                    <dt className="text-xs text-text-secondary">Total debts</dt>
                    <dd className={cn("text-heading-sm font-semibold tabular-nums", netWorth.liabilities > 0 ? "text-feedback-danger-foreground" : "text-text-primary")}>{formatCurrency(netWorth.liabilities)}</dd>
                    <p className="text-xs tabular-nums text-text-secondary">
                      Credit card debt {formatCurrency(netWorth.creditCardDebt)}
                      {netWorth.otherInstallmentDebt > 0 ? ` · Installments ${formatCurrency(netWorth.otherInstallmentDebt)}` : ""}
                    </p>
                  </div>
                </dl>
                {netWorth.unassignedCounted + netWorth.unassignedNotCounted > 0 ? <p className="mt-3 text-xs text-text-secondary">
                  {[
                    ...(netWorth.unassignedCounted > 0 ? [`Includes ${plural(netWorth.unassignedCounted, "entry", "entries")} without an account`] : []),
                    ...(netWorth.unassignedNotCounted > 0 ? [`${plural(netWorth.unassignedNotCounted, "entry", "entries")} without an account not counted, because it is unclear if the balances already include them`] : []),
                  ].join(" · ")}.{" "}
                  Tag them in <Link href="/expenses?account=none" className="text-text-link underline">expenses</Link> or <Link href="/incomes?account=none" className="text-text-link underline">income</Link>
                </p> : null}
                <ContextMeter className="mt-5" label="Assets compared with debts" segments={[
                  { id: "liquid", label: "Liquid", value: netWorth.liquidAssets, tone: "success" },
                  { id: "savings", label: "Savings/investments", value: netWorth.savingsAndInvestments, tone: "brand" },
                  { id: "debt", label: "Debts", value: netWorth.liabilities, tone: "danger" },
                ]} />
              </CardContent>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* 12-column bento: income/expense 7 + categories 5, daily 6 + cash flow 6, budgets 12 */}
            {loading ? (
              <WidgetSkeleton className="lg:col-span-7" />
            ) : monthlyData.length < 2 ? (
              <Card className="flex h-full flex-col lg:col-span-7">
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <CardTitle>Monthly income and expenses</CardTitle>
                    {trendRangeControl}
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 items-center justify-center py-8">
                  <EmptyState size="sm" icon={<SignalIcon className="size-6" />} title="No months to compare yet" description="The chart appears once the selected range has at least 2 months of data. Try a longer range" />
                </CardContent>
              </Card>
            ) : (
              <MonthlyIncomeExpenseChart
                data={monthlyData}
                headerAction={trendRangeControl}
                className="lg:col-span-7"
              />
            )}
            {loading ? (
              <WidgetSkeleton className="lg:col-span-5" />
            ) : ((summary ?? data)?.categoryExpense ?? []).length === 0 ? (
              <SparseChartNote
                className="lg:col-span-5"
                title="No spending in any category yet"
                description="No confirmed expenses this month yet"
                action={<Link href="/expenses?add=1" className={buttonVariants({ variant: "outline", size: "sm" })}>Add cash entry</Link>}
              />
            ) : (
              <ExpenseByCategoryChart
                monthStart={monthStart}
                data={((summary ?? data)?.categoryExpense ?? []).map(({ category, total }) => ({
                  category,
                  amount: total,
                  // Only compare when last month's totals were loaded; a missing category last month counts as 0.
                  previous: (summary ?? data)?.previousCategoryExpense
                    ? (summary ?? data)!.previousCategoryExpense!.find((row) => row.category === category)?.total ?? 0
                    : undefined,
                }))}
                className="lg:col-span-5"
              />
            )}

            {/* The page exists to show reports: every chart is visible, none behind a toggle. */}
            {/* Daily trend (selected month), full width */}
            {loading ? (
              <WidgetSkeleton className="lg:col-span-6" />
            ) : dailyData.every((point) => point.amount === 0) ? (
              <SparseChartNote
                className="lg:col-span-6"
                title="No confirmed expenses this month yet"
                description="Start recording and the chart will appear here"
                action={<Link href="/expenses?add=1" className={buttonVariants({ variant: "outline", size: "sm" })}>Add cash entry</Link>}
              />
            ) : (
              <DailyExpenseTrendChart
                data={dailyData}
                periodLabel={periodLabel}
                className="lg:col-span-6"
              />
            )}

            {/* Cash flow (selected month), full width */}
            {loading ? (
              <WidgetSkeleton className="lg:col-span-6" />
            ) : cashFlowData.length === 0 ? (
              <SparseChartNote
                className="lg:col-span-6"
                title="No confirmed income or expenses yet"
                description="The cash flow chart appears once you start recording"
                action={<Link href="/expenses?add=1" className={buttonVariants({ variant: "outline", size: "sm" })}>Add cash entry</Link>}
              />
            ) : (
              <CashFlowChart
                data={cashFlowData}
                periodLabel={periodLabel}
                anchored={liveBalance !== null || (filtering && accountClosing !== null)}
                className="lg:col-span-6"
              />
            )}
            {!loading && monthlyData.length >= 2 ? <MonthlyLeftoverTable data={monthlyData} rangeLabel={rangeLabel} className="lg:col-span-12" /> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
