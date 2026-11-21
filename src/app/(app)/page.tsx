"use client";

import { ArrowRightIcon, ChevronRightIcon, ClockIcon, RefreshCwIcon, TagsIcon } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useFinance } from "@/components/providers/finance-provider";
import { useMemo } from "react";
import Link from "next/link";
import { QuickEntry } from "@/components/dashboard/quick-entry";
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
import { SignedAmount } from "@/components/shared/signed-amount";
import { notify } from "@/lib/notify";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";
import { DemoBanner } from "@/components/shared/list-page";
import { BudgetOverview } from "@/components/dashboard/budget-overview";
import { paymentTotal, planPaymentsFromTerms } from "@/lib/planning";
import { SectionCard, SectionLink } from "@/components/shared/section-card";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function TodayPage() {
  const source = useDashboardSource();
  const { profile } = useFinance();
  const accountTotal = useAccountTotal();
  const { data, mode, status, lastLoadedAt, retryLoad, switchToReal } = source;
  const now = useMemo(() => new Date(), []);
  const today = toBangkokISODate(now);
  const entries = (data?.expenses ?? []).filter(row => row.expenseDate === today && row.status !== "cancelled")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  const loading = status === "loading";
  // Bills plus installment terms due by today + 14 days, and anything already overdue (was the Plans page summary).
  const obligations = useMemo(() => data ? planPaymentsFromTerms(data.bills ?? [], data.installmentDues ?? [], now) : null, [data, now]);
  const pendingCount = data?.pendingExpenses.length ?? 0;
  // Rows still in the default "อื่น ๆ" category this month (statement imports land there): the review queue.
  const uncategorizedCount = (data?.expenses ?? []).filter(row => row.status !== "cancelled" && !isInternalTransfer(row) && row.expenseDate.slice(0, 7) === data?.monthStart.slice(0, 7) && expenseCategory(row) === UNCATEGORIZED).length;
  const hour = Number(now.toLocaleString("en-US", { timeZone: "Asia/Bangkok", hour: "numeric", hourCycle: "h23" }));
  const greeting = hour < 12 ? "สวัสดีตอนเช้า" : hour < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
  const name = profile.displayName.trim();
  // First load, with nothing to show yet: the same skeleton the route's loading.tsx drew, with the real greeting.
  if (loading && !data) return <PageSkeleton layout="dashboard" title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} />;
  return <div className="space-y-6">
    <PageHeader title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} action={mode === "real" ? <div className="hidden items-center gap-2 lg:flex">{lastLoadedAt ? <p className="text-xs text-text-secondary">อัปเดต {lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}<Button variant="outline" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button></div> : null} />
    {mode === "mock" ? <DemoBanner className="mb-0" message="การเปลี่ยนแปลงจะไม่ถูกบันทึกลงฐานข้อมูลจริง" onSwitchToReal={isSupabaseConfigured ? switchToReal : undefined} /> : null}

    {status !== "error" ? <section aria-label="ภาพรวมการเงิน" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} demo={mode === "mock"} />
      <div className="grid gap-4">
        {pendingCount > 0 ? <AttentionLink href="/expenses?status=pending" title={`มี ${pendingCount} รายการรอตรวจสอบ`} detail="ตรวจหมวดและยอด แล้วยืนยันทีละรายการ" /> : null}
        {uncategorizedCount > 0 ? <AttentionLink href={`/expenses?category=${encodeURIComponent(UNCATEGORIZED)}&month=${data!.monthStart}`} title={`เดือนนี้มี ${uncategorizedCount} รายการยังไม่จัดหมวด`} detail="ส่วนใหญ่มาจาก Statement ที่นำเข้า จัดหมวดทีละหลายรายการได้ในหน้ารายการ" icon={<TagsIcon className="size-5" aria-hidden="true" />} /> : null}
        <div className="grid grid-cols-2 gap-4">
          <MonthStat label="รายรับเดือนนี้" icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={data?.monthlyIncome ?? 0} loading={loading} />
          <MonthStat label="รายจ่ายเดือนนี้" icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={data?.monthlyExpense ?? 0} loading={loading} />
        </div>
        {accountTotal.status === "ready" ? <Link href="/accounts" className="flex min-h-14 items-center justify-between gap-3 rounded-container-md border bg-surface-card p-4">
          <span><span className="block text-xs text-text-secondary">เงินในบัญชีทั้งหมด · {accountTotal.accounts} บัญชี</span><span className="mt-1 block text-heading-sm tabular-nums">{accountTotal.total < 0 ? "−" : ""}{formatCurrency(Math.abs(accountTotal.total))}</span></span>
          <ChevronRightIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
        </Link> : accountTotal.status === "partial" ? <Link href="/accounts" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link">ตั้งยอดตั้งต้นอีก {accountTotal.missing} บัญชีเพื่อดูเงินรวมทุกบัญชี <ArrowRightIcon className="size-4" aria-hidden="true" /></Link> : null}
        <Link href="/reports" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link">ดูรายงานและแนวโน้ม <ArrowRightIcon className="size-4" aria-hidden="true" /></Link>
      </div>
    </section> : null}

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <Link href="/statements" className="flex min-h-14 items-center justify-between gap-3 rounded-container-md border bg-surface-card p-4 text-text-primary"><span><span className="block text-sm font-medium">นำเข้า Statement</span><span className="block text-xs text-text-secondary">เพิ่มทีละหลายรายการจาก PDF ของ SCB EASY อ่านในเบราว์เซอร์ ไฟล์ไม่ถูกส่งออกไป</span></span><ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" /></Link>
        <QuickEntry demo={mode === "mock"} onExpense={source.recordExpense} onIncome={source.recordIncome} onSaved={() => notify.success(mode === "mock" ? "บันทึกรายการตัวอย่างแล้ว" : "บันทึกรายการแล้ว")} />
        <SectionCard title="รายจ่ายวันนี้" titleId="today-entries-title" description={status === "ready" ? `ยืนยันแล้ว ${formatCurrency(total)}` : undefined} action={<SectionLink href="/expenses" />}>
          <div>{loading ? <Skeleton className="h-28 w-full" /> : status === "error" ? <DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /> : entries.length ? <ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || expenseCategory(row)}</p><p className="text-xs text-text-secondary">{expenseCategory(row)}{row.status === "pending" ? " · รอตรวจสอบ" : ""}{isInternalTransfer(row) ? " · โอนระหว่างบัญชี" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="−" /></span></li>)}</ul> : <div className="rounded-container-sm border border-dashed p-5"><p className="font-medium">เริ่มจากรายการแรกของวันนี้</p><p className="mt-1 text-sm text-text-secondary">กาแฟ ค่าเดินทาง หรือมื้อกลางวัน บันทึกได้จากฟอร์มบันทึกรายการ</p></div>}</div>
        </SectionCard>
      </div>
      <div className="min-w-0 space-y-6">
        {status !== "error" ? <>
          {loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills bills={(data?.upcomingBills ?? []).slice(0, 3)} description={obligations ? <>ต้องจ่ายใน 14 วัน <span className="font-medium text-text-primary tabular-nums">{formatCurrency(paymentTotal(obligations.soon))}</span>{obligations.overdue.length ? <> · <span className="font-medium text-feedback-danger-foreground tabular-nums">เกินกำหนด {formatCurrency(paymentTotal(obligations.overdue))}</span></> : null} · รวมงวดผ่อน</> : undefined} />}
          {loading ? <Skeleton className="h-40 w-full" /> : <BudgetOverview summaries={data?.budgetSummary ?? []} />}
          {(data?.installmentDues?.length ?? 0) > 0 ? <Link href="/bills#installments" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link">ดูงวดผ่อนที่ยังไม่จ่าย {data!.installmentDues!.length} งวด <ArrowRightIcon className="size-4" aria-hidden="true" /></Link> : null}
        </> : null}
        {mode === "real" ? <div className="flex flex-wrap items-center gap-2 lg:hidden"><Button variant="ghost" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button>{lastLoadedAt ? <p className="text-xs text-text-secondary">{lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
      </div>
    </div>
  </div>;
}

const UNCATEGORIZED = "อื่น ๆ";

/** A "needs your attention" row on the home page: one line, one link, warning colours. */
function AttentionLink({ href, title, detail, icon = <ClockIcon className="size-5" aria-hidden="true" /> }: { href: string; title: string; detail: string; icon?: React.ReactNode }) {
  return <Link href={href} className="flex min-h-16 items-center gap-3 rounded-container-md bg-feedback-warning-background p-4 text-feedback-warning-foreground">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-container-sm bg-surface-card">{icon}</span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-xs">{detail}</span></span>
    <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
  </Link>;
}

function MonthStat({ label, icon, value, loading }: { label: string; icon: React.ReactNode; value: number; loading: boolean }) {
  return <div className="rounded-container-md border bg-surface-card p-4">
    <p className="flex items-center gap-2 text-xs text-text-secondary"><span className="flex size-7 items-center justify-center rounded-container-sm bg-background-subtle text-text-primary">{icon}</span>{label}</p>
    {loading ? <Skeleton className="mt-3 h-7 w-24" /> : <p className="mt-2 break-words text-heading-sm tabular-nums">{formatCurrency(value)}</p>}
  </div>;
}
