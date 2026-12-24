"use client";

import { useDemoMode } from "@/components/layout/demo-mode";
import { RefreshCwIcon, CardsIcon, ListIcon, UploadIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard, SectionCardLink } from "@pongpakbn/ui";
import { SignedAmount } from "@/components/shared/signed-amount";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useFinance } from "@/components/providers/finance-provider";
import { useMemo, useState } from "react";
import { cardDueRows } from "@/lib/card-statement";
import Link from "next/link";
import { StatementFreshness } from "@/components/dashboard/statement-freshness";
import { ActivityRibbon } from "@/components/shared/activity-ribbon";
import { StatCard } from "@/components/shared/stat-card";
import { SafeToSpendCard, hasSafeToSpendHero } from "@/components/dashboard/safe-to-spend-card";
import { BillPaymentDialog } from "@/components/bills/bill-payment-dialog";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { useAccountTotal } from "@/hooks/use-account-total";
import { formatCurrency, formatDate, formatCategory } from "@/lib/format";
import { formatCycleRangeLabel, isDateInCycle } from "@/lib/payday-cycle";
import { cashFlowSeries, monthOpeningBalance, toBangkokISODate, type UpcomingBill } from "@/lib/finance-calc";
import { expenseCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { chartEndBalance } from "@/lib/finance/safe-to-spend";
import { isStatementRecord } from "@/lib/statement-record";
import { notify } from "@/lib/notify";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { BudgetOverview } from "@/components/dashboard/budget-overview";
import { paymentTotal, planPaymentsFromTerms } from "@/lib/planning";
import { useAuth } from "@/components/providers/auth-provider";
import { plural } from "@/lib/plural";

export default function TodayPage() {
  const source = useDashboardSource();
  const { profile } = useFinance();
  // Saving an entry changes the accounts' balances, so the total is read again after each save from the quick entry.
  const [totalRevision, setTotalRevision] = useState(0);
  const accountTotal = useAccountTotal(totalRevision);
  const { data, mode, status, lastLoadedAt, retryLoad, switchToReal } = source;
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);
  const now = useMemo(() => new Date(), []);
  const today = toBangkokISODate(now);
  const cardRows = data ? cardDueRows(data.accounts ?? [], data.bills ?? [], data.expenses, data.incomes, data.transfers ?? [], today) : [];
  const [payingBill, setPayingBill] = useState<UpcomingBill | null>(null);
  // The payday cycle named after the month on screen (the calendar month when no income day is set).
  const cycle = data?.cycle ?? null;
  const inPeriod = (isoDate: string) => cycle ? isDateInCycle(isoDate, cycle) : isoDate.startsWith((data?.monthStart ?? today).slice(0, 7));
  const entries = (data?.expenses ?? []).filter(row => inPeriod(row.expenseDate) && row.status !== "cancelled")
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  // Pending rows are listed too, so the header names them instead of letting them look counted in the confirmed total.
  const pendingCount = entries.filter(row => row.status === "pending").length;
  // Refunds are netted out of the KPI card above, so say so here instead of showing a gross figure that contradicts it.
  const refund = data?.monthlyRefund ?? 0;
  const periodSummary = `This cycle: ${formatCurrency(total)} confirmed${refund > 0 ? ` · ${formatCurrency(refund)} refunded · ${formatCurrency(data?.monthlyExpense ?? 0)} net` : ""}${pendingCount ? ` · ${pendingCount} pending (not counted yet)` : ""}`;
  // The bank figures are read from statements: up to the newest row behind the account balances, else the newest statement row loaded.
  const statementLatest = (data?.accountsTotal?.status === "ready" ? data.accountsTotal.latestStatementDate : null) ?? latestStatementDate([...(data?.expenses ?? []), ...(data?.incomes ?? [])].filter(isStatementRecord).map(row => row.statementOrigin?.date ?? ("expenseDate" in row ? row.expenseDate : row.incomeDate)));
  const loading = status === "loading";
  // Without the hero tile (not set up yet, or an empty account) the donut column is gone too, so the rest takes the full 12 columns.
  const wide = !hasSafeToSpendHero(data?.safeToSpend ?? null);
  // This cycle's end-of-day balance, anchored to the live balance so the last point is the real figure. Without a trusted live balance there is no line to draw.
  const cashFlowPoints = useMemo(() => {
    const live = chartEndBalance(data?.safeToSpend);
    if (!data || live === null) return [];
    const incomeDay = data.financialSettings?.incomeDay ?? null;
    const opening = monthOpeningBalance(live, data.incomes, data.expenses, now, incomeDay, data.monthStart);
    return cashFlowSeries(opening, data.incomes, data.expenses, now, [], incomeDay, data.monthStart).map(point => ({ date: point.date, label: point.dayLabel, value: point.endBalance }));
  }, [data, now]);
  // Bills plus installment terms due by today + 14 days, and anything already overdue (was the Plans page summary).
  const obligations = useMemo(() => data ? planPaymentsFromTerms(data.bills ?? [], data.installmentDues ?? [], now) : null, [data, now]);
  const hour = Number(now.toLocaleString("en-US", { timeZone: "Asia/Bangkok", hour: "numeric", hourCycle: "h23" }));
  const leftThisCycle = Math.round(((data?.monthlyIncome ?? 0) - (data?.monthlyExpense ?? 0)) * 100) / 100;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = profile.displayName.trim();
  // First load, with nothing to show yet: the same skeleton the route's loading.tsx drew, with the real greeting.
  if (loading && !data) return <PageSkeleton layout="dashboard" title={name ? `${greeting}, ${name}` : greeting} description={formatDate(now)} />;
  return <div className="space-y-6">
    <PageHeader title={name ? `${greeting}, ${name}` : greeting} description={formatDate(now)} action={<div className="flex items-center gap-2">{mode === "real" ? <div className="hidden items-center gap-2 lg:flex">{lastLoadedAt ? <p className="text-xs text-text-secondary">Updated {lastLoadedAt.toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}<Button variant="outline" size="sm" disabled={source.refreshing} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> Refresh</Button></div> : null}<Button variant="outline" render={<Link href="/expenses?add=1" />}>Add cash entry</Button><Button render={<Link href="/statements" />}><UploadIcon className="size-4" aria-hidden="true" />Import statement</Button></div>} />

    {/* The bank figures are read from statements; this says up to which day, so a stale balance is never mistaken for today's. */}
    {status === "error" ? null : <div className="mb-4"><StatementFreshness statementDate={statementLatest} today={today} /></div>}

    {/* One bento grid. Row 1: what you can spend, with its cat, two tiles tall; beside it income and spending, and left this cycle under them. Row 2: the calculation donut (two rows tall), this cycle's spending, what is due. Row 3: the bank balance beside the donut. Row 4: budgets. On a phone: two columns, tiles in reading order. */}
    {/* A failed load fills the page with one message; the grid below would otherwise show a half-empty card. */}
    {status === "error" ? <DashboardLoadError error={source.loadError} onRetry={retryLoad} /> : <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
    <SafeToSpendCard stats={
<>
      <MonthStat wide={wide} label="Income this cycle" cycle={cycle} icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={data?.monthlyIncome ?? 0} loading={loading} />
      <MonthStat wide={wide} label="Expenses this cycle" cycle={cycle} icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={data?.monthlyExpense ?? 0} loading={loading} />
      {/* What this cycle left on its own (income minus spending). Never carried over and not the bank balance. */}
      <Link href="/reports" className={`col-span-2 block rounded-container-md transition-colors ${wide ? 'sm:col-span-1 lg:col-span-4' : 'lg:col-span-6'} hover:[&_[data-slot=stat-card]]:bg-interactive-hover`}>
        <StatCard className="h-full" label="Left this cycle" icon={<CardsIcon className="size-4" aria-hidden="true" />} value={`${leftThisCycle < 0 ? "−" : ""}${formatCurrency(Math.abs(leftThisCycle))}`} hint="Income minus expenses for this cycle, nothing carried over" loading={loading} />
      </Link>
    </>
} result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} demo={mode === "mock"} canSignIn={authConfigured} accountsMissing={data?.accountsTotal?.status === "missing" ? data.accountsTotal.missing.map(a => a.name) : null} accounts={data?.accounts} />

      {/* this cycle's spending: tile 5 of 12; after the bills on a phone */}
      <div className={`col-span-2 flex min-w-0 flex-col gap-3 max-lg:order-5 ${wide ? 'lg:col-span-7' : 'lg:col-span-5'}`}>
        <SectionCard className="flex-1" title="Expenses this cycle" description={status === "ready" ? periodSummary : undefined} action={<SectionCardLink as={Link} href="/expenses" />}>
          <div>{loading ? <Skeleton className="h-28 w-full" /> : entries.length ? <><ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || "Not specified"}</p><p className="text-xs text-text-secondary">{formatCategory(expenseCategory(row))}{row.status === "pending" ? " · Pending" : ""}{isInternalTransfer(row) ? " · Transfer between accounts" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="-" /></span></li>)}</ul>{entries.length > 5 ? <p className="pt-2 text-xs text-text-secondary">and {entries.length - 5} more</p> : null}</> : <EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title="No expenses this cycle yet" description="Coffee, fares or lunch: add them with the add button" />}</div>
        </SectionCard>
      </div>
      {/* what is coming due: tile 4 of 12; above this cycle's spending on a phone */}
      <div className={`col-span-2 grid min-w-0 grid-cols-[minmax(0,1fr)] ${wide ? 'lg:col-span-5' : 'lg:col-span-4'}`}>
        {
          loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills onPay={setPayingBill} bills={(data?.upcomingBills ?? []).slice(0, 3)} cardRows={cardRows.slice(0, 3)} description={obligations ? <>Due in 14 days <span className="font-medium text-text-primary tabular-nums">{formatCurrency(paymentTotal(obligations.soon))}</span>{obligations.overdue.length ? <> · <span className="font-medium text-feedback-danger-foreground tabular-nums">Overdue {formatCurrency(paymentTotal(obligations.overdue))}</span></> : null} · includes installments</> : undefined} />
        }
      </div>
      {/* The real bank balance is an extra: it appears only once balances have been entered. It sits beside the donut's second row, so the grid has no gaps. */}
      {accountTotal.status === "ready" ? (
        <Link href="/wallet?view=manage" className={`col-span-2 block max-lg:order-5 rounded-container-md transition-colors ${wide ? 'lg:col-span-12' : 'lg:col-span-9'} hover:[&_[data-slot=stat-card]]:bg-interactive-hover`}>
          <StatCard className="h-full" label="Money in all accounts" icon={<CardsIcon className="size-4" aria-hidden="true" />} value={`${accountTotal.total < 0 ? "−" : ""}${formatCurrency(Math.abs(accountTotal.total))}`} hint={`${plural(accountTotal.accounts, "account")}${accountTotal.unassignedCounted > 0 ? ` · includes ${plural(accountTotal.unassignedCounted, "entry", "entries")} without an account` : ""} · View accounts and transfers`} />
        </Link>
      ) : null}
      {/* Cash flow preview under the safe-to-spend tiles: drag across the line to read any day of this cycle. */}
      {!loading && cashFlowPoints.length >= 2 ? <div className="col-span-2 min-w-0 max-lg:order-5 lg:col-span-12">
        <SectionCard title="Cash flow this cycle" description={`Estimated end-of-day balance${(data?.safeToSpend?.unclearExpenses ?? 0) > 0 ? ", with unclear expenses taken off" : ""}. Drag to look back`} action={<SectionCardLink as={Link} href="/reports" />}>
          <ActivityRibbon data={cashFlowPoints} label="Cash flow trend this cycle" />
        </SectionCard>
      </div> : null}
      {/* Row 3 — budgets across the full width */}
      <div className={`col-span-2 min-w-0 max-lg:order-6 lg:col-span-12`}>{loading ? <Skeleton className="h-40 w-full" /> : <BudgetOverview summaries={data?.budgetSummary ?? []} />}</div>
    </div>}
        {payingBill ? <BillPaymentDialog key={payingBill.id + payingBill.nextDueDate} bill={payingBill} dueDate={payingBill.nextDueDate} demo={mode === "mock"}
      onClose={() => setPayingBill(null)}
      onSaved={() => { notify.success(mode === "mock" ? "Marked as paid (demo mode)" : "Marked as paid"); setPayingBill(null); setTotalRevision(n => n + 1); retryLoad(); }} /> : null}

    {mode === "real" ? <div className="flex flex-wrap items-center gap-2 lg:hidden"><Button variant="ghost" size="sm" disabled={source.refreshing} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> Refresh</Button>{lastLoadedAt ? <p className="text-xs text-text-secondary">{lastLoadedAt.toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
  </div>;
}

/** Latest day among the dates of statement-imported rows, or null when nothing was imported. ISO dates sort as text. */
function latestStatementDate(dates: string[]): string | null {
  return dates.reduce<string | null>((latest, date) => (!latest || date > latest ? date : latest), null);
}

/** Income/expense of the month: the app's one StatCard, linking to the month's full picture on /reports. */
function MonthStat({ label, icon, value, loading, wide, cycle }: { wide: boolean; cycle: { start: string; end: string } | null; label: string; icon: React.ReactNode; value: number; loading: boolean }) {
  return <Link href="/reports" className={`block rounded-container-md transition-colors ${wide ? "lg:col-span-4" : "lg:col-span-3"} hover:[&_[data-slot=stat-card]]:bg-interactive-hover`}>
    <StatCard className="h-full" label={label} icon={icon} value={formatCurrency(value)} hint={cycle ? formatCycleRangeLabel(cycle) : "View this month’s report"} loading={loading} />
  </Link>;
}
