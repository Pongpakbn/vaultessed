"use client";

import { useDemoMode } from "@/components/layout/demo-mode";
import { RefreshCwIcon, CardsIcon, ListIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { SignedAmount, SectionCard, SectionCardLink } from "@pongpakbn/ui";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useFinance } from "@/components/providers/finance-provider";
import { useMemo, useState } from "react";
import { cardDueRows } from "@/lib/card-statement";
import Link from "next/link";
import { QuickEntry } from "@/components/dashboard/quick-entry";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card";
import { BillPaymentDialog } from "@/components/bills/bill-payment-dialog";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { useAccountTotal } from "@/hooks/use-account-total";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate, type UpcomingBill } from "@/lib/finance-calc";
import { expenseCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { isStatementRecord } from "@/lib/statement-record";
import { notify } from "@/lib/notify";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { BudgetOverview } from "@/components/dashboard/budget-overview";
import { paymentTotal, planPaymentsFromTerms } from "@/lib/planning";
import { useAuth } from "@/components/providers/auth-provider";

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
  // Always opens on "today" and never flips by itself: a card that changes its own meaning is how a month total gets read as today's.
  const [payingBill, setPayingBill] = useState<UpcomingBill | null>(null);
  const [period, setPeriod] = useState<"today" | "month">("today");
  const periodLabel = period === "today" ? "วันนี้" : "เดือนนี้";
  const monthPrefix = (data?.monthStart ?? today).slice(0, 7);
  const entries = (data?.expenses ?? []).filter(row => (period === "today" ? row.expenseDate === today : row.expenseDate.startsWith(monthPrefix)) && row.status !== "cancelled")
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  // Pending rows are listed too, so the header names them instead of letting them look counted in the confirmed total.
  const pendingCount = entries.filter(row => row.status === "pending").length;
  const periodSummary = `${periodLabel} ยืนยันแล้ว ${formatCurrency(total)}${pendingCount ? ` · รอตรวจสอบ ${pendingCount} รายการ (ยังไม่นับ)` : ""}`;
  const statementLatest = latestStatementDate([...(data?.expenses ?? []), ...(data?.incomes ?? [])].filter(isStatementRecord).map(row => row.statementOrigin?.date ?? ("expenseDate" in row ? row.expenseDate : row.incomeDate)));
  const loading = status === "loading";
  // Bills plus installment terms due by today + 14 days, and anything already overdue (was the Plans page summary).
  const obligations = useMemo(() => data ? planPaymentsFromTerms(data.bills ?? [], data.installmentDues ?? [], now) : null, [data, now]);
  const hour = Number(now.toLocaleString("en-US", { timeZone: "Asia/Bangkok", hour: "numeric", hourCycle: "h23" }));
  const greeting = hour < 12 ? "สวัสดีตอนเช้า" : hour < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
  const name = profile.displayName.trim();
  // First load, with nothing to show yet: the same skeleton the route's loading.tsx drew, with the real greeting.
  if (loading && !data) return <PageSkeleton layout="dashboard" title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} />;
  return <div className="space-y-6">
    <PageHeader title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} action={<div className="flex items-center gap-2">{mode === "real" ? <div className="hidden items-center gap-2 lg:flex">{lastLoadedAt ? <p className="text-xs text-text-secondary">อัปเดต {lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}<Button variant="outline" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button></div> : null}<QuickEntry demo={mode === "mock"} preferredAccountId={null} onExpense={source.recordExpense} onIncome={source.recordIncome} onSaved={() => { setTotalRevision(n => n + 1); notify.success(mode === "mock" ? "บันทึกรายการตัวอย่างแล้ว" : "บันทึกรายการแล้ว"); }} /></div>} />

    {/* Row 1 — the hero: how much is still spendable (full width; its own two columns when there is real data) */}
    {status !== "error" ? <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} demo={mode === "mock"} canSignIn={authConfigured} accountsMissing={data?.accountsTotal?.status === "missing" ? data.accountsTotal.missing.map(a => a.name) : null} /> : null}

    {/* Row 2 — the month in numbers: the same StatCard row as Reports and Bills; always every account */}
    {status !== "error" ? <StatGrid label="ภาพรวมเดือนนี้">
      <MonthStat label="รายรับเดือนนี้" icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={data?.monthlyIncome ?? 0} loading={loading} />
      <MonthStat label="รายจ่ายเดือนนี้" icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={data?.monthlyExpense ?? 0} loading={loading} />
      {accountTotal.status === "ready" ? (
        <Link href="/wallet?view=manage" className="block rounded-container-md transition-colors hover:[&_[data-stat-card]]:bg-interactive-hover">
          <StatCard className="h-full" label="เงินในบัญชีทั้งหมด" icon={<CardsIcon className="size-4" aria-hidden="true" />} value={`${accountTotal.total < 0 ? "−" : ""}${formatCurrency(Math.abs(accountTotal.total))}`} hint={`${accountTotal.accounts} บัญชี · ดูบัญชีและเงินโอน`} />
        </Link>
      ) : (
        <Link href="/wallet?view=manage" className="block rounded-container-md transition-colors hover:[&_[data-stat-card]]:bg-interactive-hover">
          <StatCard className="h-full" label="เงินในบัญชีทั้งหมด" icon={<CardsIcon className="size-4" aria-hidden="true" />} value="—" hint={accountTotal.status === "partial" ? `ตั้งยอดตั้งต้นอีก ${accountTotal.missing} บัญชีเพื่อดูเงินรวม` : "ตั้งยอดตั้งต้นของบัญชีเพื่อดูเงินรวม"} />
        </Link>
      )}
    </StatGrid> : null}

    {/* Row 3 — today (left) and what is coming (right), stretched to one height so neither column leaves a gap under it */}
    <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <SectionCard className="flex-1" title={`รายจ่าย${periodLabel}`} description={status === "ready" ? periodSummary : undefined} action={<div className="flex items-center gap-3"><SegmentedControl label="ช่วงเวลาของรายการ" value={period} onChange={setPeriod} options={[["today", "วันนี้"], ["month", "เดือนนี้"]] as const} /><SectionCardLink as={Link} href="/expenses" /></div>}>
          <div>{loading ? <Skeleton className="h-28 w-full" /> : status === "error" ? <DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /> : entries.length ? <><ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || "ไม่ระบุ"}</p><p className="text-xs text-text-secondary">{expenseCategory(row)}{row.status === "pending" ? " · รอตรวจสอบ" : ""}{isInternalTransfer(row) ? " · โอนระหว่างบัญชี" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="-" /></span></li>)}</ul>{entries.length > 5 ? <p className="pt-2 text-xs text-text-secondary">และอีก {entries.length - 5} รายการ</p> : null}</> : <EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title={period === "today" ? "เริ่มจากรายการแรกของวันนี้" : "เดือนนี้ยังไม่มีรายจ่าย"} description="กาแฟ ค่าเดินทาง หรือมื้อกลางวัน บันทึกได้จากปุ่มเพิ่มรายการ" />}</div>
        </SectionCard>
        {statementLatest ? <p className="text-xs text-text-secondary">ข้อมูล Statement ล่าสุดถึง {formatDate(statementLatest)}</p> : null}
      </div>
      {/* On a phone the single column puts what is coming due above today's spending; from lg it is the right-hand column. */}
      <div className="grid min-w-0 max-lg:order-first">
        {status !== "error" ? (
          loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills onPay={setPayingBill} bills={(data?.upcomingBills ?? []).slice(0, 3)} cardRows={cardRows.slice(0, 3)} description={obligations ? <>ต้องจ่ายใน 14 วัน <span className="font-medium text-text-primary tabular-nums">{formatCurrency(paymentTotal(obligations.soon))}</span>{obligations.overdue.length ? <> · <span className="font-medium text-feedback-danger-foreground tabular-nums">เกินกำหนด {formatCurrency(paymentTotal(obligations.overdue))}</span></> : null} · รวมงวดผ่อน</> : undefined} />
        ) : null}
      </div>
    </div>

    {/* Row 4 — budgets across the full width: three categories side by side instead of stacked in a narrow column */}
    {status !== "error" ? (loading ? <Skeleton className="h-40 w-full" /> : <BudgetOverview summaries={data?.budgetSummary ?? []} />) : null}
        {payingBill ? <BillPaymentDialog key={payingBill.id + payingBill.nextDueDate} bill={payingBill} dueDate={payingBill.nextDueDate} demo={mode === "mock"}
      onClose={() => setPayingBill(null)}
      onSaved={() => { notify.success(mode === "mock" ? "บันทึกจ่ายแล้ว (โหมดตัวอย่าง)" : "บันทึกจ่ายแล้ว"); setPayingBill(null); setTotalRevision(n => n + 1); retryLoad(); }} /> : null}

    {mode === "real" ? <div className="flex flex-wrap items-center gap-2 lg:hidden"><Button variant="ghost" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button>{lastLoadedAt ? <p className="text-xs text-text-secondary">{lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
  </div>;
}

/** Latest day among the dates of statement-imported rows, or null when nothing was imported. ISO dates sort as text. */
function latestStatementDate(dates: string[]): string | null {
  return dates.reduce<string | null>((latest, date) => (!latest || date > latest ? date : latest), null);
}

/** Income/expense of the month: the app's one StatCard, linking to the month's full picture on /reports. */
function MonthStat({ label, icon, value, loading }: { label: string; icon: React.ReactNode; value: number; loading: boolean }) {
  return <Link href="/reports" className="block rounded-container-md transition-colors hover:[&_[data-stat-card]]:bg-interactive-hover">
    <StatCard className="h-full" label={label} icon={icon} value={formatCurrency(value)} hint="ดูรายงานเดือนนี้" loading={loading} />
  </Link>;
}
