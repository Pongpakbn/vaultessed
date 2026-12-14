"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarClockIcon, CardsIcon, ShuffleIcon } from "@pongpakbn/icons";

import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { WALLET_LINKS, WALLET_TITLE } from "@/lib/navigation";
import { useDemoMode } from "@/components/layout/demo-mode";
import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { CardInfoPanel, CardSections } from "@/components/wallet/card-details";
import { CardAppearanceDialog } from "@/components/wallet/card-appearance-dialog";
import { CardStack, type StackItem } from "@/components/wallet/card-stack";
import { TiltCard } from "@/components/wallet/tilt-card";
import { WalletCard, WalletCardBack } from "@/components/wallet/wallet-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { sortAccounts } from "@/lib/account-kinds";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import { accountMonthView } from "@/lib/home-account-view";
import { useAuth } from "@/components/providers/auth-provider";
import { accountDetail, billsForAccount, cardVariant, walletCardSummary } from "@/lib/wallet";
import { cardDesign, presetDesign, toneSlot, useWalletCardDesigns } from "@/lib/wallet-card-design";

export function WalletContent() {
  const source = useDashboardSource();
  const { data, mode, status, retryLoad, switchToReal } = source;
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);
  const today = useMemo(() => toBangkokISODate(new Date()), []);
  const accounts = useMemo(() => sortAccounts((data?.accounts ?? []).filter(a => !a.archivedAt)), [data?.accounts]);
  // Which card is in front is only this page's own choice; nothing else follows it.
  const [selected, select] = useState<string>("");
  const account = accounts.find(a => a.id === selected) ?? accounts[0] ?? null;
  const [designs, setDesign] = useWalletCardDesigns();
  const [customizing, setCustomizing] = useState(false);

  if (status === "loading" && !data) return <PageSkeleton layout="dashboard" title={WALLET_TITLE} description="บัญชีและบัตรทั้งหมดของคุณ เลือกใบที่อยากดู" />;
  if (status === "error") return <><PageHeader title={WALLET_TITLE} tabs={<SectionNavigation links={WALLET_LINKS} label="ส่วนบัญชีและบัตร" />} /><DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /></>;
  if (!data) return null;

  const expenses = data.expenses, incomes = data.incomes, transfers = data.transfers ?? [];
  const summary = account ? walletCardSummary(account, expenses, incomes, transfers, today) : null;
  const view = account ? accountMonthView(expenses, incomes, transfers, account.id, data.monthStart) : null;
  const detail = account ? accountDetail(account.id, expenses, incomes, data.monthStart) : null;
  const netTransfer = view ? view.transferIn - view.transferOut : 0;
  const statement = summary?.statement?.status === "ready" ? summary.statement : null;

  const selectedDesign = account ? cardDesign(designs, account.id, presetDesign((data.accounts ?? []).findIndex(other => other.id === account.id))) : null;
  const items: StackItem[] = [
    ...accounts.map(a => {
      // Keyed on the stored order, not the sorted one, so making a card the default does not repaint it.
      const design = cardDesign(designs, a.id, presetDesign((data.accounts ?? []).findIndex(other => other.id === a.id)));
      const variant = cardVariant(a.kind);
      const back = variant === "credit" || variant === "debit" ? (f: { className: string }) => <WalletCardBack account={a} summary={walletCardSummary(a, expenses, incomes, transfers, today)} month={accountMonthView(expenses, incomes, transfers, a.id, data.monthStart)} design={design} {...f} /> : undefined;
      return { id: a.id, label: a.name, accentSlot: toneSlot(design.tone), back, face: (f: { className: string; style: React.CSSProperties }) => <WalletCard account={a} summary={walletCardSummary(a, expenses, incomes, transfers, today)} design={design} {...f} /> };
    }),
  ];

  return <>
    <PageHeader title={WALLET_TITLE} tabs={<SectionNavigation links={WALLET_LINKS} label="ส่วนบัญชีและบัตร" />} description="เลือกบัตรหรือบัญชีเพื่อดูยอดและรายละเอียดของใบนั้น" />
    {!accounts.length ? <Card><CardContent><EmptyState title="ยังไม่มีบัญชีหรือบัตร" description="เพิ่มบัญชีธนาคาร บัตรเครดิต หรือเงินสด แล้วจะแสดงเป็นบัตรที่นี่" action={<Link href="/accounts" className={buttonVariants({})}>เพิ่มบัญชี</Link>} /></CardContent></Card> : <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="rounded-container-md border bg-surface-card p-4 sm:p-5 lg:col-span-8">
          <CardStack items={items} selectedId={account?.id ?? ""} onSelect={select} />
          <p className="mt-3 text-center"><Button variant="outline" size="sm" onClick={() => setCustomizing(true)}>ปรับแต่งบัตรใบนี้</Button></p>
        </div>
        <div className="lg:col-span-4">
          {account && summary && detail ? <CardInfoPanel account={account} summary={summary} detail={detail} /> : null}
        </div>
      </div>

      <StatGrid columns={4} label={`สรุปของ ${account?.name ?? ""}`}>
        {account && summary && view ? <>
          <StatCard label={summary.variant === "credit" ? "ยอดค้าง" : "ยอดคงเหลือ"} icon={<CardsIcon className="size-4" aria-hidden="true" />} value={summary.variant === "credit" ? (summary.owed === null ? "ยังไม่ตั้งยอด" : formatCurrency(summary.owed)) : summary.balance === null ? "ยังไม่ตั้งยอด" : formatCurrency(summary.balance)} />
          {summary.variant === "credit"
            ? <StatCard label="ต้องจ่ายรอบนี้" icon={<CalendarClockIcon className="size-4" aria-hidden="true" />} value={statement ? formatCurrency(statement.outstanding) : "ยังไม่พร้อม"} hint={statement ? `ภายใน ${statement.dueDate}` : "ตั้งวันตัดรอบและวันครบกำหนด"} />
            : <StatCard label="รายรับเดือนนี้" icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={formatCurrency(view.monthlyIncome)} />}
          <StatCard label="รายจ่ายเดือนนี้" icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={formatCurrency(view.monthlyExpense)} />
          <StatCard label="เงินโอนเดือนนี้" icon={<ShuffleIcon className="size-4" aria-hidden="true" />} value={netTransfer === 0 ? formatCurrency(0) : `${netTransfer > 0 ? "+" : "−"}${formatCurrency(Math.abs(netTransfer))}`} hint={`เข้า ${formatCurrency(view.transferIn)} · ออก ${formatCurrency(view.transferOut)}`} />
        </> : null}
      </StatGrid>

      {account && summary && detail ? <CardSections summary={summary} detail={detail} bills={billsForAccount(data.bills ?? [], account.id)} /> : null}
      {account && selectedDesign ? <CardAppearanceDialog open={customizing} onOpenChange={setCustomizing} cardName={account.name} design={selectedDesign} onDesign={patch => setDesign(account.id, patch)}
        preview={<TiltCard key={account.id}
          front={summary ? <WalletCard account={account} summary={summary} design={selectedDesign} /> : null}
          back={["credit", "debit"].includes(cardVariant(account.kind)) && summary && view ? <WalletCardBack account={account} summary={summary} month={view} design={selectedDesign} className="aspect-auto h-full" /> : undefined} />} /> : null}
    </div>}
  </>;
}
