"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { CalendarClockIcon, CardsIcon, ShuffleIcon } from "@pongpakbn/icons";

import { PageHeader } from "@/components/layout/page-header";
import { useDemoMode } from "@/components/layout/demo-mode";
import { PageSkeleton, WidgetSkeleton } from "@/components/skeletons/page-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { CardInfoPanel, CardSections } from "@/components/wallet/card-details";
import { CardBillsTab, CardTransactionsTab } from "@/components/wallet/wallet-detail-tabs";
import { getInstallments } from "@/lib/data/installments";
import type { InstallmentState } from "@/lib/installments";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@pongpakbn/ui";
import { useQueryFilter } from "@/hooks/use-query-filter";
import { CardAppearanceDialog } from "@/components/wallet/card-appearance-dialog";
import { ActivityRibbon } from "@/components/shared/activity-ribbon";
import { TiltCard } from "@/components/wallet/tilt-card";
import { WalletCard, WalletCardBack } from "@/components/wallet/wallet-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { dailyBalanceSeries } from "@/lib/balance-ribbon";
import { sortAccounts } from "@/lib/account-kinds";
import { countableExpensesInMonth, dailyExpenseSeries, toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import { accountMonthView } from "@/lib/home-account-view";
import { useAuth } from "@/components/providers/auth-provider";
import { accountDetail, billsForAccount, cardVariant, plansForAccount, walletCardSummary } from "@/lib/wallet";
import { cardDesign, presetDesign, useWalletCardDesigns } from "@/lib/wallet-card-design";
import { cardImage, useWalletCardImages } from "@/lib/wallet-card-images";


type Tab = "overview" | "transactions" | "bills";
const TAB_OPTIONS = [["overview", "Overview"], ["transactions", "Transactions"], ["bills", "Bills & installments"]] as const;

/** One card on its own page: the card itself, its facts, this month's figures and where to go next. */
// Loaded on demand (recharts is heavy) and only drawn once the month has enough entries to make a trend.
const DailyExpenseTrendChart = dynamic(() => import("@/components/charts/DailyExpenseTrendChart").then(m => m.DailyExpenseTrendChart), { ssr: false, loading: () => <WidgetSkeleton /> });
/** Confirmed expenses a month needs before a daily trend says anything; fewer would be a few dots on a flat line. */
const TREND_MIN_ENTRIES = 5;

export function WalletDetailContent({ accountId }: { accountId: string }) {
  const source = useDashboardSource();
  const { data, mode, status, retryLoad, switchToReal } = source;
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);
  const today = useMemo(() => toBangkokISODate(new Date()), []);
  const accounts = useMemo(() => sortAccounts((data?.accounts ?? []).filter(a => !a.archivedAt)), [data?.accounts]);
  const account = accounts.find(a => a.id === accountId) ?? null;
  const [designs, setDesign] = useWalletCardDesigns();
  const [images, setImage] = useWalletCardImages();
  const [customizing, setCustomizing] = useState(false);
  // The tab lives in this page's ?tab= only, so it is shareable and goes nowhere else; "overview" is the bare address.
  const [tab, setTab] = useQueryFilter<Tab>("tab", "overview");
  // Plans are not in the dashboard snapshot, so they load here; the tab label needs their count before the tab opens. Demo has none.
  const [installments, setInstallments] = useState<InstallmentState | null>(null);
  useEffect(() => {
    if (mode === "mock") return;
    let active = true;
    getInstallments().then(next => { if (active) setInstallments(next); }).catch(() => { if (active) setInstallments({ plans: [], payments: [] }); });
    return () => { active = false; };
  }, [mode]);

  if (status === "loading" && !data) return <PageSkeleton layout="dashboard" title="Card details" />;
  if (status === "error") return <><PageHeader title="Card details" /><DashboardLoadError error={source.loadError} onRetry={retryLoad} /></>;
  if (!data) return null;
  if (!account) return <>
    <PageHeader title="Card details" back={{ href: "/wallet", label: "Accounts & cards" }} />
    <Card><CardContent><EmptyState title="This account or card was not found" description="It may have been deleted or hidden. Go back and choose from your cards" action={<Link href="/wallet" className={buttonVariants({})}>Back to accounts & cards</Link>} /></CardContent></Card>
  </>;

  const expenses = data.expenses, incomes = data.incomes, transfers = data.transfers ?? [];
  const summary = walletCardSummary(account, expenses, incomes, transfers, today);
  const view = accountMonthView(expenses, incomes, transfers, account.id, data.monthStart);
  const detail = accountDetail(account.id, expenses, incomes, data.monthStart);
  const monthExpenses = expenses.filter(row => row.analysis?.accountId === account.id);
  const trendNow = new Date();
  const showTrend = countableExpensesInMonth(monthExpenses, trendNow).length >= TREND_MIN_ENTRIES;
  const accountName = (id: string) => (data.accounts ?? []).find(other => other.id === id)?.name ?? "Other accounts";
  const accountBills = billsForAccount(data.bills ?? [], account.id);
  const billCount = accountBills.length + (installments ? plansForAccount(installments.plans, account.id).length : 0);
  const netTransfer = view.transferIn - view.transferOut;
  const statement = summary.statement?.status === "ready" ? summary.statement : null;
  // Keyed on the stored order, not the sorted one, so making a card the default does not repaint it.
  const design = cardDesign(designs, account.id, presetDesign((data.accounts ?? []).findIndex(other => other.id === account.id)));
  const image = cardImage(images, account.id);
  const hasBack = ["credit", "debit"].includes(cardVariant(account.kind));
  const planCount = installments ? plansForAccount(installments.plans, account.id).length : undefined;
  const back = hasBack ? <WalletCardBack account={account} summary={summary} month={view} design={design} className="aspect-auto h-full" billCount={accountBills.length} planCount={planCount} /> : undefined;
  // End-of-day balance for each day of this period (credit cards: what is owed), the same figure the card shows.
  const ribbon = dailyBalanceSeries(account, expenses, incomes, transfers, data.monthStart, today, summary.variant === "credit");

  return <>
    <PageHeader title={account.name} description="Details and activity for this card" back={{ href: "/wallet", label: "Accounts & cards" }} />
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="rounded-container-md border bg-surface-card p-4 sm:p-5 lg:col-span-8">
          <div className="mx-auto w-full max-w-md">
            <TiltCard key={account.id} front={<WalletCard account={account} summary={summary} design={design} image={image} />} back={back} />
          </div>
          <p className="mt-4 text-center"><Button variant="outline" size="sm" onClick={() => setCustomizing(true)}>Customize this card</Button></p>
        </div>
        <div className="lg:col-span-4"><CardInfoPanel account={account} summary={summary} detail={detail} /></div>
      </div>

      <StatGrid columns={4} label={`Summary of ${account.name}`}>
        <StatCard label={summary.variant === "credit" ? "Owed" : "Current balance"} icon={<CardsIcon className="size-4" aria-hidden="true" />} value={summary.variant === "credit" ? (summary.owed === null ? "No balance set" : formatCurrency(summary.owed)) : summary.balance === null ? "No balance set" : formatCurrency(summary.balance)} />
        {summary.variant === "credit"
          ? <StatCard label="Due this cycle" icon={<CalendarClockIcon className="size-4" aria-hidden="true" />} value={statement ? formatCurrency(statement.outstanding) : "Not ready yet"} hint={statement ? `By ${formatDate(statement.dueDate)}` : "Set the statement and due days"} />
          : <StatCard label="Income this month" icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={formatCurrency(view.monthlyIncome)} />}
        <StatCard label="Expenses this month" icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={formatCurrency(view.monthlyExpense)} />
        <StatCard label="Transfers this month" icon={<ShuffleIcon className="size-4" aria-hidden="true" />} value={netTransfer === 0 ? formatCurrency(0) : `${netTransfer > 0 ? "+" : "−"}${formatCurrency(Math.abs(netTransfer))}`} hint={<><span className="whitespace-nowrap">In {formatCurrency(view.transferIn)}</span> · <span className="whitespace-nowrap">Out {formatCurrency(view.transferOut)}</span></>} />
      </StatGrid>

      {/* Card and figures stay above the tabs, so switching tabs never hides the balance or what is due. */}
      <Tabs value={tab} onValueChange={value => setTab(value as Tab)}>
        <TabsList aria-label="Sections of this card">
          {TAB_OPTIONS.map(([value, label]) => <TabsTrigger key={value} value={value}>{value === "bills" && billCount ? `${label} (${billCount})` : label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="overview" className="mt-6">{ribbon.length >= 2 ? <section aria-label="Daily balance" className="mb-6 rounded-container-md border bg-surface-card p-4 sm:p-5"><h2 className="mb-3 text-heading-sm">{summary.variant === "credit" ? "Daily amount owed" : "Daily balance"}</h2><ActivityRibbon data={ribbon} label={summary.variant === "credit" ? "Trend of what is owed on the card this month" : "Trend of the account balance this month"} /></section> : null}<CardSections accountId={account.id} summary={summary} detail={detail} bills={[]} parts={["statement", "categories", "recent"]} onShowAllTransactions={() => setTab("transactions")} />{showTrend ? <div className="mt-6"><DailyExpenseTrendChart data={dailyExpenseSeries(monthExpenses, trendNow)} /></div> : null}</TabsContent>
        <TabsContent value="transactions" className="mt-6"><CardTransactionsTab accountId={account.id} expenses={expenses} incomes={incomes} transfers={transfers} accountName={accountName} demo={mode === "mock"} onChanged={retryLoad} /></TabsContent>
        <TabsContent value="bills" className="mt-6"><CardBillsTab accountId={account.id} bills={accountBills} plans={mode === "mock" ? { plans: [], payments: [] } : installments && { ...installments, plans: plansForAccount(installments.plans, account.id) }} /></TabsContent>
      </Tabs>
      <CardAppearanceDialog open={customizing} onOpenChange={setCustomizing} cardName={account.name} design={design} onDesign={patch => setDesign(account.id, patch)} image={image} onImage={next => setImage(account.id, next)}
        preview={<TiltCard key={account.id} front={<WalletCard account={account} summary={summary} design={design} image={image} />} back={back} />} />
    </div>
  </>;
}
