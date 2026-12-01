"use client";

import { useDemoMode } from "@/components/layout/demo-mode";
import { CalendarClockIcon, ChevronRightIcon, ClockIcon, RefreshCwIcon, SignalIcon, TagsIcon, UploadIcon, CardsIcon } from "@pongpakbn/icons";
import { SignedAmount, SectionCard, SectionCardLink } from "@pongpakbn/ui";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { useFinance } from "@/components/providers/finance-provider";
import { useMemo } from "react";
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
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function TodayPage() {
  const source = useDashboardSource();
  const { profile } = useFinance();
  const accountTotal = useAccountTotal();
  const { data, mode, status, lastLoadedAt, retryLoad, switchToReal } = source;
  // sample data → the shell shows the demo banner (one place, every page)
  useDemoMode(mode === "mock", isSupabaseConfigured ? switchToReal : undefined);
  const now = useMemo(() => new Date(), []);
  const today = toBangkokISODate(now);
  const entries = (data?.expenses ?? []).filter(row => row.expenseDate === today && row.status !== "cancelled")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  // Pending rows are listed too, so the header names them instead of letting them look counted in the confirmed total.
  const pendingToday = entries.filter(row => row.status === "pending").length;
  const todaySummary = `ยืนยันแล้ว ${formatCurrency(total)}${pendingToday ? ` · รอตรวจสอบ ${pendingToday} รายการ (ยังไม่นับ)` : ""}`;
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

    {/* Row 1 — the hero: how much is still spendable (full width; its own two columns when there is real data) */}
    {status !== "error" ? <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} demo={mode === "mock"} /> : null}

    {/* Row 2 — the month in numbers: the same StatCard row as Reports and Bills */}
    {status !== "error" ? <StatGrid label="ภาพรวมเดือนนี้">
      <MonthStat label="รายรับเดือนนี้" icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={data?.monthlyIncome ?? 0} loading={loading} />
      <MonthStat label="รายจ่ายเดือนนี้" icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={data?.monthlyExpense ?? 0} loading={loading} />
      {accountTotal.status === "ready" ? (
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
        {pendingCount > 0 || uncategorizedCount > 0 ? <section aria-label="ต้องจัดการ" className="grid gap-3">
          {pendingCount > 0 ? <AttentionLink href="/expenses?status=pending" title={`มี ${pendingCount} รายการรอตรวจสอบ`} detail="ตรวจหมวดและยอด แล้วยืนยันทีละรายการ" /> : null}
          {uncategorizedCount > 0 ? <AttentionLink href={`/expenses?category=${encodeURIComponent(UNCATEGORIZED)}&month=${data!.monthStart}`} title={`เดือนนี้มี ${uncategorizedCount} รายการอยู่ในหมวด "${UNCATEGORIZED}"`} detail="รายการจาก Statement ลงหมวดนี้ก่อน ตรวจแล้วจัดหมวดทีละหลายรายการได้ในหน้ารายการ" icon={<TagsIcon className="size-5" aria-hidden="true" />} /> : null}
        </section> : null}
        <QuickEntry demo={mode === "mock"} onExpense={source.recordExpense} onIncome={source.recordIncome} onSaved={() => notify.success(mode === "mock" ? "บันทึกรายการตัวอย่างแล้ว" : "บันทึกรายการแล้ว")} />
        <SectionCard title="รายจ่ายวันนี้" description={status === "ready" ? todaySummary : undefined} action={<SectionCardLink as={Link} href="/expenses" />}>
          <div>{loading ? <Skeleton className="h-28 w-full" /> : status === "error" ? <DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /> : entries.length ? <><ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || "ไม่ระบุ"}</p><p className="text-xs text-text-secondary">{expenseCategory(row)}{row.status === "pending" ? " · รอตรวจสอบ" : ""}{isInternalTransfer(row) ? " · โอนระหว่างบัญชี" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="-" /></span></li>)}</ul>{entries.length > 5 ? <p className="pt-2 text-xs text-text-secondary">และอีก {entries.length - 5} รายการ</p> : null}</> : <div className="rounded-container-sm border border-dashed p-5"><p className="font-medium">เริ่มจากรายการแรกของวันนี้</p><p className="mt-1 text-sm text-text-secondary">กาแฟ ค่าเดินทาง หรือมื้อกลางวัน บันทึกได้จากฟอร์มบันทึกรายการ</p></div>}</div>
        </SectionCard>
      </div>
      <div className="min-w-0 space-y-6">
        {status !== "error" ? <>
          {loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills bills={(data?.upcomingBills ?? []).slice(0, 3)} description={obligations ? <>ต้องจ่ายใน 14 วัน <span className="font-medium text-text-primary tabular-nums">{formatCurrency(paymentTotal(obligations.soon))}</span>{obligations.overdue.length ? <> · <span className="font-medium text-feedback-danger-foreground tabular-nums">เกินกำหนด {formatCurrency(paymentTotal(obligations.overdue))}</span></> : null} · รวมงวดผ่อน</> : undefined} />}
          {loading ? <Skeleton className="h-40 w-full" /> : <BudgetOverview summaries={data?.budgetSummary ?? []} />}
        </> : null}
        {/* Shortcuts: the links that used to float as loose text between cards, gathered in one card of rows */}
        <SectionCard title="ทางลัด">
          <ul className="-my-1 divide-y">
            <ShortcutRow href="/statements" icon={<UploadIcon className="size-4" aria-hidden="true" />} title="นำเข้า Statement" detail="เพิ่มทีละหลายรายการจาก PDF ของ SCB EASY อ่านในเบราว์เซอร์ ไฟล์ไม่ถูกส่งออกไป" />
            {(data?.installmentDues?.length ?? 0) > 0 ? <ShortcutRow href="/bills#installments" icon={<CalendarClockIcon className="size-4" aria-hidden="true" />} title={`งวดผ่อนที่ยังไม่จ่าย ${data!.installmentDues!.length} งวด`} detail="ดูและบันทึกจ่ายในหน้าบิล" /> : null}
            <ShortcutRow href="/reports" icon={<SignalIcon className="size-4" aria-hidden="true" />} title="รายงานและแนวโน้ม" detail="สรุปรายเดือน หมวดที่ใช้มาก และกระแสเงินสด" />
          </ul>
        </SectionCard>
        {mode === "real" ? <div className="flex flex-wrap items-center gap-2 lg:hidden"><Button variant="ghost" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button>{lastLoadedAt ? <p className="text-xs text-text-secondary">{lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
      </div>
    </div>
  </div>;
}

const UNCATEGORIZED = "อื่น ๆ";

/** A "needs your attention" row on the home page: one line, one link, warning colours. */
function AttentionLink({ href, title, detail, icon = <ClockIcon className="size-5" aria-hidden="true" /> }: { href: string; title: string; detail: string; icon?: React.ReactNode }) {
  // A to-do, not a warning: the neutral card surface (amber is reserved for real warnings such as an over-budget category).
  return <Link href={href} className="flex min-h-16 items-center gap-3 rounded-container-md border bg-surface-card p-4 text-text-primary transition-colors hover:bg-interactive-hover">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-text-brand">{icon}</span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-text-secondary">{detail}</span></span>
    <ChevronRightIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
  </Link>;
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
