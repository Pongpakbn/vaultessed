"use client";

import { ArrowRightIcon, ChevronRightIcon, ClockIcon, RefreshCwIcon } from "@pongpakbn/icons";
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
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { expenseCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { SignedAmount } from "@/components/shared/signed-amount";
import { notify } from "@/lib/notify";
import { DashboardLoadError } from "@/components/dashboard/dashboard-load-error";

export default function TodayPage() {
  const source = useDashboardSource();
  const { profile } = useFinance();
  const { data, mode, status, lastLoadedAt, retryLoad } = source;
  const now = useMemo(() => new Date(), []);
  const today = toBangkokISODate(now);
  const entries = (data?.expenses ?? []).filter(row => row.expenseDate === today && row.status !== "cancelled")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  const loading = status === "loading";
  const pendingCount = data?.pendingExpenses.length ?? 0;
  const hour = Number(now.toLocaleString("en-US", { timeZone: "Asia/Bangkok", hour: "numeric", hourCycle: "h23" }));
  const greeting = hour < 12 ? "สวัสดีตอนเช้า" : hour < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
  const name = profile.displayName.trim();
  // First load, with nothing to show yet: the same skeleton the route's loading.tsx drew, with the real greeting.
  if (loading && !data) return <PageSkeleton layout="dashboard" title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} />;
  return <div className="space-y-6">
    <PageHeader title={name ? `${greeting} ${name}` : greeting} description={formatDate(now)} action={mode === "mock" ? <p className="hidden rounded-container-sm bg-background-subtle px-4 py-2 text-xs text-text-secondary lg:block">โหมดตัวอย่าง · ไม่บันทึกข้อมูลจริง</p> : mode === "real" ? <div className="hidden items-center gap-2 lg:flex">{lastLoadedAt ? <p className="text-xs text-text-secondary">อัปเดต {lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}<Button variant="outline" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button></div> : null} />
    {mode === "mock" ? <p className="rounded-container-sm bg-background-subtle px-4 py-2 text-xs text-text-secondary lg:hidden"><span className="font-medium text-text-primary">โหมดตัวอย่าง</span> · ไม่บันทึกข้อมูลจริง</p> : null}

    {status !== "error" ? <section aria-label="ภาพรวมการเงิน" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} />
      <div className="grid gap-4">
        {pendingCount > 0 ? <Link href="/expenses?status=pending" className="flex min-h-16 items-center gap-3 rounded-container-md bg-feedback-warning-background p-4 text-feedback-warning-foreground">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-container-sm bg-surface-card"><ClockIcon className="size-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium">มี {pendingCount} รายการรอยืนยัน</span><span className="block text-xs">ตรวจหมวดและยอด แล้วยืนยันทีละรายการ</span></span>
          <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
        </Link> : null}
        <div className="grid grid-cols-2 gap-4">
          <MonthStat label="รายรับเดือนนี้" icon={<ArrowDownLeftIcon className="size-4" aria-hidden="true" />} value={data?.monthlyIncome ?? 0} loading={loading} />
          <MonthStat label="รายจ่ายเดือนนี้" icon={<ArrowUpRightIcon className="size-4" aria-hidden="true" />} value={data?.monthlyExpense ?? 0} loading={loading} />
        </div>
        <Link href="/reports" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link">ดูรายงานและแนวโน้ม <ArrowRightIcon className="size-4" aria-hidden="true" /></Link>
      </div>
    </section> : null}

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <Link href="/statements" className="flex min-h-14 items-center justify-between gap-3 rounded-container-md border bg-surface-card p-4 text-text-primary"><span><span className="block text-sm font-medium">นำเข้า Statement</span><span className="block text-xs text-text-secondary">ทางหลักในการเพิ่มรายการ อ่าน PDF จาก SCB EASY ในเบราว์เซอร์ ไฟล์ไม่ถูกส่งออกไป</span></span><ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" /></Link>
        <QuickEntry demo={mode === "mock"} onExpense={source.recordExpense} onIncome={source.recordIncome} onSaved={() => notify.success(mode === "mock" ? "บันทึกรายการตัวอย่างแล้ว" : "บันทึกรายการแล้ว")} />
        <section aria-labelledby="today-entries-title" className="rounded-container-md border bg-surface-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="today-entries-title" className="text-heading-sm">รายจ่ายวันนี้</h2><Link href="/expenses" className="inline-flex min-h-11 items-center gap-2 text-xs text-text-link">ดูทั้งหมด <ArrowRightIcon aria-hidden="true" className="size-4" /></Link></div>{status === "ready" ? <p className="text-sm text-text-secondary">ยืนยันแล้ว {formatCurrency(total)}</p> : null}
          <div className="mt-2">{loading ? <Skeleton className="h-28 w-full" /> : status === "error" ? <DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /> : entries.length ? <ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || expenseCategory(row)}</p><p className="text-xs text-text-secondary">{expenseCategory(row)}{row.status === "pending" ? " · รอตรวจสอบ" : ""}{isInternalTransfer(row) ? " · โอนระหว่างบัญชี" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="−" /></span></li>)}</ul> : <div className="rounded-container-sm border border-dashed p-5"><p className="font-medium">เริ่มจากรายการแรกของวันนี้</p><p className="mt-1 text-sm text-text-secondary">กาแฟ ค่าเดินทาง หรือมื้อกลางวัน บันทึกได้จากฟอร์มบันทึกรายการ</p></div>}</div>
        </section>
      </div>
      <div className="min-w-0 space-y-6">
        {status !== "error" ? <>
          {loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills bills={(data?.upcomingBills ?? []).slice(0, 3)} />}
          {(data?.installmentDues?.length ?? 0) > 0 ? <Link href="/bills#installments" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link">ดูงวดผ่อนที่ยังไม่จ่าย {data!.installmentDues!.length} งวด <ArrowRightIcon className="size-4" aria-hidden="true" /></Link> : null}
        </> : null}
        {mode === "real" ? <div className="flex flex-wrap items-center gap-2 lg:hidden"><Button variant="ghost" size="sm" disabled={loading} onClick={retryLoad}><RefreshCwIcon className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button>{lastLoadedAt ? <p className="text-xs text-text-secondary">{lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
      </div>
    </div>
  </div>;
}

function MonthStat({ label, icon, value, loading }: { label: string; icon: React.ReactNode; value: number; loading: boolean }) {
  return <div className="rounded-container-md border bg-surface-card p-4">
    <p className="flex items-center gap-2 text-xs text-text-secondary"><span className="flex size-7 items-center justify-center rounded-container-sm bg-background-subtle text-text-primary">{icon}</span>{label}</p>
    {loading ? <Skeleton className="mt-3 h-7 w-24" /> : <p className="mt-2 break-words text-heading-sm tabular-nums">{formatCurrency(value)}</p>}
  </div>;
}
