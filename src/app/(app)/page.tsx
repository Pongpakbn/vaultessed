"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { QuickEntry } from "@/components/dashboard/quick-entry";
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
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
  const { data, mode, status, lastLoadedAt, retryLoad } = source;
  const now = useMemo(() => new Date(), []);
  const today = toBangkokISODate(now);
  const entries = (data?.expenses ?? []).filter(row => row.expenseDate === today && row.status !== "cancelled")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = entries.filter(row => row.status === "confirmed" && !isInternalTransfer(row))
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  const loading = status === "loading";
  return <div className="mx-auto max-w-6xl space-y-7">
    <PageHeader title="บันทึกวันนี้" description={formatDate(now)} action={mode === "mock" ? <p className="hidden rounded-lg bg-muted px-4 py-2 text-xs text-muted-foreground lg:block">โหมดตัวอย่าง · ไม่บันทึกข้อมูลจริง</p> : <Link href="/reports" className="hidden min-h-11 items-center gap-2 text-sm text-link lg:inline-flex">ดูรายงานการเงิน <ArrowRight className="size-4" aria-hidden="true" /></Link>} />
    {mode === "mock" ? <p className="rounded-lg bg-muted px-4 py-2 text-xs text-muted-foreground lg:hidden"><span className="font-medium text-foreground">โหมดตัวอย่าง</span> · ไม่บันทึกข้อมูลจริง</p> : null}
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-7">
        <QuickEntry demo={mode === "mock"} onExpense={source.recordExpense} onIncome={source.recordIncome} onSaved={() => notify.success(mode === "mock" ? "บันทึกรายการตัวอย่างแล้ว" : "บันทึกรายการแล้ว")} />
        <section aria-labelledby="today-entries-title" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="today-entries-title" className="text-h6">รายจ่ายวันนี้</h2><Link href="/expenses" className="inline-flex min-h-11 items-center gap-2 text-xs text-link">ดูทั้งหมด <ArrowRight aria-hidden="true" className="size-4" /></Link></div>{status === "ready" ? <p className="text-sm text-muted-foreground">ยืนยันแล้ว {formatCurrency(total)}</p> : null}
          {loading ? <Skeleton className="h-28 w-full" /> : status === "error" ? <DashboardLoadError saved={source.lastSavedRecord} error={source.loadError} onRetry={retryLoad} /> : entries.length ? <ul className="divide-y">{entries.slice(0, 5).map(row => <li key={row.id} className="flex items-center justify-between gap-4 py-4"><div className="min-w-0"><p className="break-words font-medium">{row.merchantName || expenseCategory(row)}</p><p className="text-xs text-muted-foreground">{expenseCategory(row)}{row.status === "pending" ? " · รอตรวจสอบ" : ""}{isInternalTransfer(row) ? " · โอนระหว่างบัญชี" : ""}</p></div><span className="shrink-0 font-medium tabular-nums"><SignedAmount amount={row.amount} sign="−" /></span></li>)}</ul> : <div className="rounded-xl border border-dashed p-6"><p className="font-medium">เริ่มจากรายการแรกของวันนี้</p><p className="mt-1 text-sm text-muted-foreground">กาแฟ ค่าเดินทาง หรือมื้อกลางวัน บันทึกได้จากฟอร์มด้านบน</p></div>}
        </section>
      </div>
      <aside className="min-w-0 space-y-6 lg:sticky lg:top-8" aria-label="ภาพรวมและแผนการเงิน">
        <h2 className="hidden text-h5 lg:block">ภาพรวมการเงิน</h2>
        {status !== "error" ? <>
          <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={lastLoadedAt ?? now} loading={loading} />
          {(data?.pendingExpenses.length ?? 0) > 0 ? <Link href="/expenses?status=pending" className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-warning-soft p-4 text-sm text-warning-strong"><span>มี {data!.pendingExpenses.length} รายการรอตรวจสอบ</span><ArrowRight className="size-4 shrink-0" aria-hidden="true" /></Link> : null}
          <section className="space-y-3"><h2 className="text-h6">เดือนนี้</h2><div className="grid grid-cols-2 gap-4 border-y py-4"><div><p className="text-xs text-muted-foreground">รับเข้า</p>{loading ? <Skeleton className="mt-2 h-7 w-24" /> : <p className="mt-1 break-words text-h5 tabular-nums">{formatCurrency(data?.monthlyIncome ?? 0)}</p>}</div><div><p className="text-xs text-muted-foreground">รายจ่ายสุทธิ</p>{loading ? <Skeleton className="mt-2 h-7 w-24" /> : <p className="mt-1 break-words text-h5 tabular-nums">{formatCurrency(data?.monthlyExpense ?? 0)}</p>}</div></div><Link href="/reports" className="inline-flex min-h-11 items-center gap-2 text-sm text-link">ดูรายงานและแนวโน้ม <ArrowRight className="size-4" aria-hidden="true" /></Link></section>
          {loading ? <Skeleton className="h-40 w-full" /> : <UpcomingBills bills={(data?.upcomingBills ?? []).slice(0, 2)} />}
          {(data?.installmentDues?.length ?? 0) > 0 ? <Link href="/bills#installments" className="inline-flex min-h-11 items-center gap-2 text-sm text-link">ดูงวดผ่อนที่ยังไม่จ่าย {data!.installmentDues!.length} งวด <ArrowRight className="size-4" aria-hidden="true" /></Link> : null}
        </> : null}
        {mode === "real" ? <div className="flex flex-wrap items-center gap-2"><Button variant="ghost" size="sm" disabled={loading} onClick={retryLoad}><RefreshCw className="size-4" aria-hidden="true" /> โหลดล่าสุด</Button>{lastLoadedAt ? <p className="text-xs text-muted-foreground">{lastLoadedAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}</p> : null}</div> : null}
      </aside>
    </div>
  </div>;
}
