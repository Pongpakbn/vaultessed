"use client";

import { useDemoMode } from "@/components/layout/demo-mode";
import { CalendarClockIcon, ChevronRightIcon, RefreshCwIcon, SignalIcon, UploadIcon, CardsIcon, ListIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { SignedAmount, SectionCard, SectionCardLink } from "@pongpakbn/ui";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useFinance } from "@/components/providers/finance-provider";
import { useMemo } from "react";
import { SelectedAccountBar } from "@/components/wallet/selected-account-bar";
import { accountBalance } from "@/lib/account-activity";
import { sortAccounts } from "@/lib/account-kinds";
import { ALL_ACCOUNTS, accountMonthView, homeTabAccounts } from "@/lib/home-account-view";
import { useSelectedAccount } from "@/lib/selected-account";
import { cardDueRows } from "@/lib/card-statement";
import Link from "next/link";
import { QuickEntry } from "@/components/dashboard/quick-entry";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/skeletons/page-skeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { useAccountTotal } from "@/hooks/use-account-total";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { expenseCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { notify } from "@/lib/notify";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { BudgetOverview } from "@/components/dashboard/budget-overview";
import { paymentTotal, planPaymentsFromTerms } from "@/lib/planning";
import { useAuth } from "@/components/providers/auth-provider";

export default function TodayPage() {
  const source = useDashboardSource();
  const { profile } = useFinance();
  const accountTotal = useAccountTotal();
  const { data, mode, status, lastLoadedAt, retryLoad, switchToReal } = source;
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);
  const now = useMemo(() => new Date(), []);
  const today = toBangkokISODate(now);
  // Account tabs: only with two or more visible accounts; the choice is remembered on this device.
  const tabs = useMemo(() => homeTabAccounts(data?.accounts ?? [], sortAccounts), [data?.accounts]);
  // The same chosen card as the wallet page and every list: changing it here changes it everywhere.
  const { selected } = useSelectedAccount(tabs);
  const account = selected === ALL_ACCOUNTS ? null : tabs.find(a => a.id === selected) ?? null;
  const accountView = account && data ? accountMonthView(data.expenses, data.incomes, data.transfers ?? [], account.id, data.monthStart) : null;
  const accountBal = account && data ? accountBalance(account, data.expenses, data.incomes, data.transfers ?? [], today) : null;
  const isCard = account?.kind === "credit_card";
  const cardRows = data ? cardDueRows(data.accounts ?? [], data.bills ?? [], data.expenses, data.incomes, data.transfers ?? [], today) : [];
  const entries = (data?.expenses ?? []).filter(row => row.expenseDate === today && row.status !== "cancelled" && (!account || row.analysis?.accountId === account.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  // Pending rows are listed too, so the header names them instead of letting them look counted in the confirmed total.
  const pendingToday = entries.filter(row => row.status === "pending").length;
  const todaySummary = `ยืนยันแล้ว ${formatCurrency(total)}${pendingToday ? ` · รอตรวจสอบ ${pendingToday} รายการ (ยังไม่นับ)` : ""}`;
  const loading = status === "loading";
  // Bills plus installment terms due by today + 14 days, and anything already overdue (was the Plans page summary).
  const obligations = useMemo(() => data ? planPaymentsFromTerms(data.bills ?? [], data.installmentDues ?? [], now) : null, [data, now]);
  const hour = Number(now.toLocaleString("en-US", { timeZone: "Asia/Bangkok", hour: "numeric", hourCycle: "h23" }));
  const greeting = hour < 12 ? "สวัสดีตอนเช้า" : hour < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
  const name = profile.displayName.trim();
  // First load, with nothing to show yet: the same skeleton the route's loading.tsx drew, with the real greeting.
  if (loading && !data) return <PageSkeleton layout="dashboard" title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} />;
  return <div className="space-y-6">
    <PageHeader title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} action={<div className="flex items-center gap-2">{mode === "real" ? <div className="hidden items-center gap-2 lg:flex">{lastLoadedAt ? <p className="text-xs text-text-secondary">อัปเดต {lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}<Button variant="outline" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button></div> : null}</div>} />

    <SelectedAccountBar note="ยอดเดือนนี้ บันทึกด่วน และรายจ่ายวันนี้กรองตามบัตรนี้" />

    {/* Row 1 — the hero: how much is still spendable (full width; its own two columns when there is real data) */}
    {status !== "error" ? <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} demo={mode === "mock"} canSignIn={authConfigured} accountsMissing={data?.accountsTotal?.status === "missing" ? data.accountsTotal.missing.map(a => a.name) : null} /> : null}

    {/* Row 2 — the month in numbers: the same StatCard row as Reports and Bills; one account's own when a tab is chosen */}
    {status !== "error" ? <StatGrid label={account ? `ภาพรวมเดือนนี้ของ ${account.name}` : "ภาพรวมเดือนนี้"}>
      <MonthStat label={account ? "รายรับเดือนนี้ (บัญชีนี้)" : "รายรับเดือนนี้"} icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={accountView ? accountView.monthlyIncome : data?.monthlyIncome ?? 0} loading={loading} />
      <MonthStat label={account ? "รายจ่ายเดือนนี้ (บัญชีนี้)" : "รายจ่ายเดือนนี้"} icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={accountView ? accountView.monthlyExpense : data?.monthlyExpense ?? 0} loading={loading} />
      {account && accountView ? (
        <Link href="/accounts" className="block rounded-container-md transition-colors hover:[&_[data-stat-card]]:bg-interactive-hover">
          <StatCard className="h-full" label={isCard ? "ยอดค้างบัตร" : "เงินในบัญชีนี้"} icon={<CardsIcon className="size-4" aria-hidden="true" />}
            value={accountBal == null ? "—" : isCard ? formatCurrency(Math.abs(Math.min(accountBal, 0))) : `${accountBal < 0 ? "−" : ""}${formatCurrency(Math.abs(accountBal))}`}
            hint={accountBal == null ? "ตั้งยอดตั้งต้นเพื่อดูยอด" : accountView.transferIn || accountView.transferOut ? `โอนเข้า ${formatCurrency(accountView.transferIn)} · โอนออก ${formatCurrency(accountView.transferOut)} เดือนนี้` : "ไม่มีเงินโอนเดือนนี้"} />
        </Link>
      ) : accountTotal.status === "ready" ? (
        <Link href="/accounts" className="block rounded-container-md transition-colors hover:[&_[data-stat-card]]:bg-interactive-hover">
          <StatCard className="h-full" label="เงินในบัญชีทั้งหมด" icon={<CardsIcon className="size-4" aria-hidden="true" />} value={`${accountTotal.total < 0 ? "−" : ""}${formatCurrency(Math.abs(accountTotal.total))}`} hint={`${accountTotal.accounts} บัญชี · ดูบัญชีและเงินโอน`} />
        </Link>
      ) : (
        <Link href="/accounts" className="block rounded-container-md transition-colors hover:[&_[data-stat-card]]:bg-interactive-hover">
          <StatCard className="h-full" label="เงินในบัญชีทั้งหมด" icon={<CardsIcon className="size-4" aria-hidden="true" />} value="—" hint={accountTotal.status === "partial" ? `ตั้งยอดตั้งต้นอีก ${accountTotal.missing} บัญชีเพื่อดูเงินรวม` : "ตั้งยอดตั้งต้นของบัญชีเพื่อดูเงินรวม"} />
        </Link>
      )}
    </StatGrid> : null}

    {/* Row 3 — what to do (left) and what is coming (right) */}
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <QuickEntry demo={mode === "mock"} preferredAccountId={account?.id ?? null} onExpense={source.recordExpense} onIncome={source.recordIncome} onSaved={() => notify.success(mode === "mock" ? "บันทึกรายการตัวอย่างแล้ว" : "บันทึกรายการแล้ว")} />
        <SectionCard title={account ? `รายจ่ายวันนี้ · ${account.name}` : "รายจ่ายวันนี้"} description={status === "ready" ? todaySummary : undefined} action={<SectionCardLink as={Link} href="/expenses" />}>
          <div>{loading ? <Skeleton className="h-28 w-full" /> : status === "error" ? <DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /> : entries.length ? <><ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || "ไม่ระบุ"}</p><p className="text-xs text-text-secondary">{expenseCategory(row)}{row.status === "pending" ? " · รอตรวจสอบ" : ""}{isInternalTransfer(row) ? " · โอนระหว่างบัญชี" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="-" /></span></li>)}</ul>{entries.length > 5 ? <p className="pt-2 text-xs text-text-secondary">และอีก {entries.length - 5} รายการ</p> : null}</> : <EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title="เริ่มจากรายการแรกของวันนี้" description="กาแฟ ค่าเดินทาง หรือมื้อกลางวัน บันทึกได้จากฟอร์มบันทึกรายการ" />}</div>
        </SectionCard>
      </div>
      <div className="min-w-0 space-y-6">
        {status !== "error" ? <>
          {loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills bills={(data?.upcomingBills ?? []).slice(0, 3)} cardRows={cardRows.slice(0, 3)} description={obligations ? <>ต้องจ่ายใน 14 วัน <span className="font-medium text-text-primary tabular-nums">{formatCurrency(paymentTotal(obligations.soon))}</span>{obligations.overdue.length ? <> · <span className="font-medium text-feedback-danger-foreground tabular-nums">เกินกำหนด {formatCurrency(paymentTotal(obligations.overdue))}</span></> : null} · รวมงวดผ่อน</> : undefined} />}
          {loading ? <Skeleton className="h-40 w-full" /> : <BudgetOverview summaries={data?.budgetSummary ?? []} />}
        </> : null}
        {/* Shortcuts: the links that used to float as loose text between cards, gathered in one card of rows */}
        <SectionCard title="ทางลัด">
          <ul className="-my-1 divide-y">
            {!data?.safeToSpend ? <ShortcutRow href="/statements" icon={<UploadIcon className="size-4" aria-hidden="true" />} title="นำเข้า Statement" detail="เพิ่มทีละหลายรายการจาก PDF ของ SCB EASY" /> : null}
            {(data?.installmentDues?.length ?? 0) > 0 ? <ShortcutRow href="/bills#installments" icon={<CalendarClockIcon className="size-4" aria-hidden="true" />} title={`งวดผ่อนที่ยังไม่จ่าย ${data!.installmentDues!.length} งวด`} detail="ดูและบันทึกจ่ายในหน้าบิล" /> : null}
            <ShortcutRow href="/reports" icon={<SignalIcon className="size-4" aria-hidden="true" />} title="รายงานและแนวโน้ม" detail="สรุปรายเดือน หมวดที่ใช้มาก และกระแสเงินสด" />
          </ul>
        </SectionCard>
        {mode === "real" ? <div className="flex flex-wrap items-center gap-2 lg:hidden"><Button variant="ghost" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button>{lastLoadedAt ? <p className="text-xs text-text-secondary">{lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
      </div>
    </div>
  </div>;
}

/** One row of the shortcuts card: icon tile, title, one-line detail, chevron. */
function ShortcutRow({ href, icon, title, detail }: { href: string; icon: React.ReactNode; title: string; detail: string }) {
  return <li><Link href={href} className="-mx-2 flex min-h-14 items-center gap-3 rounded-container-sm px-2 py-3 transition-colors hover:bg-interactive-hover">
    <span className="flex size-8 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-text-primary">{icon}</span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-text-secondary">{detail}</span></span>
    <ChevronRightIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
  </Link></li>;
}

/** Income/expense of the month: the app's one StatCard (same card as Reports and Bills). */
function MonthStat({ label, icon, value, loading }: { label: string; icon: React.ReactNode; value: number; loading: boolean }) {
  return <StatCard label={label} icon={icon} value={formatCurrency(value)} loading={loading} />;
}
