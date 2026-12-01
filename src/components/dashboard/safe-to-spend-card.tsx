"use client";

// Safe-to-spend hero card. The number arrives PRE-COMPUTED from
// @/lib/data/dashboard (never calculated here). States:
//   • result + not loading → full breakdown
//   • result while refreshing → keep showing the last numbers
//   • null + loading        → loading placeholder
//   • null + not loading    → setup state (never fake numbers)

import { AlertCircleIcon, CheckCircleIcon, InfoIcon, SettingsIcon } from "@pongpakbn/icons";
import { SignedAmount } from "@pongpakbn/ui";
import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { SAFE_TO_SPEND_TONE } from "@/lib/status-tone";
import { cn } from "@/lib/utils";
import type { SafeToSpendResult } from "@/types/finance";

const STATUS_META: Record<
  SafeToSpendResult["status"],
  { label: string; icon: typeof CheckCircleIcon }
> = {
  safe: { label: "ปลอดภัย", icon: CheckCircleIcon },
  caution: { label: "ควรระวัง", icon: AlertCircleIcon },
  at_risk: { label: "เสี่ยงเกินงบ", icon: AlertCircleIcon },
};

export function SafeToSpendCard({
  result,
  calculatedAt,
  loading = false,
  demo = false,
}: {
  result: SafeToSpendResult | null;
  calculatedAt: Date;
  loading?: boolean;
  /** Sample mode cannot save finance settings, so the setup link would lead to a locked page. */
  demo?: boolean;
}) {
  const r = result; // narrowed copy for JSX guards below
  const isSetup = !loading && r === null;
  const isLoading = loading && r === null;
  if ((r?.balanceReviewCount ?? 0) > 0) return <Card><CardContent className="space-y-3">
    <h2 className="text-heading-sm">ตรวจอีก {r!.balanceReviewCount} รายการเพื่อดูเงินใช้ได้</h2>
    <p className="text-sm text-text-secondary">รายการเหล่านี้เกิดวันเดียวกับที่ตรวจยอด แต่ยังไม่ทราบว่าเกิดก่อนหรือหลังเวลานั้น เลือกว่าแต่ละรายการรวมอยู่ในยอดแล้วหรือยัง เพื่อป้องกันการนับเงินซ้ำ</p>
    <Link href="/balance-review" className={buttonVariants({ variant: "outline" })}>ตรวจรายการที่ยังไม่ชัดเจน</Link>
  </CardContent></Card>;

  // Setup explains why no spendable amount is shown; never substitute
  // recorded monthly cash flow for an actual balance checkpoint.
  if (isSetup) {
    return (
      <section aria-label="เงินที่ยังใช้ได้" className="space-y-4 rounded-container-md border bg-surface-card p-5 text-text-primary">
        <h2 className="flex items-center gap-2 text-label-lg"><InfoIcon className="size-5 shrink-0 text-text-brand" aria-hidden="true" />เงินที่ยังใช้ได้</h2>
        <p className="text-sm text-text-secondary">ระบุยอดเงินจริงและเงินที่ต้องกันไว้ แล้วดูได้ทันทีว่าเหลือใช้ได้ประมาณเท่าไร</p>
        {demo ? (
          <p className="text-sm text-text-secondary">โหมดตัวอย่างตั้งยอดเงินจริงไม่ได้ <Link href="/login?next=/settings/finance" className="text-text-link underline">เข้าสู่ระบบ</Link> แล้วตั้งยอดเงิน การ์ดนี้จะคำนวณเงินที่ใช้ได้ให้</p>
        ) : (
          <Link
            href="/settings/finance"
            className={buttonVariants({ variant: "outline" })}
          >
            <SettingsIcon className="size-4" />
            เริ่มตั้งค่าการเงิน
          </Link>
        )}
      </section>
    );
  }

  // While loading, show a neutral placeholder the size of the common setup card. The hero
  // card below inverts with the theme, so drawing it here flashed a big white block in dark
  // mode before the real card replaced it.
  if (isLoading) {
    return (
      <section aria-label="เงินที่ยังใช้ได้" aria-busy="true" className="space-y-4 rounded-container-md border bg-surface-card p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-10 w-44" />
      </section>
    );
  }

  const reserved = r ? [
    { label: "บิลและงวดผ่อน", amount: r.upcomingBills, tone: "bg-text-inverse/45" },
    { label: "เงินสำรอง", amount: r.safetyBuffer, tone: "bg-text-inverse/25" },
    ...(r.plannedSavings > 0 ? [{ label: "เงินออมตามแผน", amount: r.plannedSavings, tone: "bg-text-inverse/12" }] : []),
  ] : [];
  const meterTotal = r ? Math.max(r.liveBalance, Math.max(r.safeToSpend, 0) + reserved.reduce((sum, row) => sum + row.amount, 0)) : 0;
  const pct = (value: number) => (meterTotal > 0 ? `${Math.max(0, (value / meterTotal) * 100)}%` : "0%");

  return (
    <section aria-label="เงินที่ยังใช้ได้" data-hero-card className="rounded-container-md bg-surface-inverse p-6 text-text-inverse">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-text-inverse/70">
              ใช้ได้อีก{r?.windowEnd ? ` ถึง ${formatDate(r.windowEnd)}` : ""}
            </p>
            {r ? (
              <StatusBadge tone={SAFE_TO_SPEND_TONE[r.status]} icon={STATUS_META[r.status].icon}>
                {STATUS_META[r.status].label}
              </StatusBadge>
            ) : null}
          </div>
          {r ? (
            <p className="mt-2 break-words text-display-md tabular-nums">{formatCurrency(r.safeToSpend)}</p>
          ) : null}
          <p className="mt-1 text-xs text-text-inverse/70">ค่าประมาณจากข้อมูลที่บันทึก ไม่ใช่ยอดจากบัญชีธนาคาร</p>
          {r ? (
            <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-text-inverse/10" aria-hidden="true">
              <span className="bg-text-inverse" style={{ width: pct(r.safeToSpend) }} />
              {reserved.map(row => <span key={row.label} className={row.tone} style={{ width: pct(row.amount) }} />)}
            </div>
          ) : null}
        </div>

        {r ? (
          <dl className="space-y-2 text-sm md:border-l md:border-text-inverse/15 md:pl-6">
            <div className="flex justify-between gap-3 text-text-inverse/75"><dt>ยอดเงินโดยประมาณ</dt><dd className="tabular-nums"><SignedAmount sign="auto" amount={r.liveBalance} /></dd></div>
            {reserved.map(row => (
              <div key={row.label} className="flex justify-between gap-3 text-text-inverse/75">
                <dt className="flex items-center gap-2"><span className={cn("size-2 rounded-full", row.tone)} aria-hidden="true" />{row.label}</dt>
                <dd className="tabular-nums"><SignedAmount sign="-" amount={row.amount} /></dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-text-inverse/15 pt-2 font-semibold">
              <dt className="flex items-center gap-2"><span className="size-2 rounded-full bg-text-inverse" aria-hidden="true" />ใช้ได้</dt>
              <dd className="tabular-nums">{formatCurrency(r.safeToSpend)}</dd>
            </div>
          </dl>
        ) : null}
      </div>

      {r ? (
        <details className="mt-5 border-t border-text-inverse/15 pt-3 text-text-inverse/75">
          <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-inverse">ยอดนี้คำนวณอย่างไร</summary>
          <div className="space-y-2 pb-1 text-xs">
            {(r.overdueBills ?? 0) > 0 ? <p className="text-sm text-text-inverse">รวมบิลและงวดผ่อนค้างที่ยังไม่จ่าย {formatCurrency(r.overdueBills!)}</p> : null}
            {r.expectedIncome > 0 ? <p className="rounded-container-sm bg-text-inverse/10 p-3 text-sm">คาดการณ์หลังรายรับเข้า{r.nextIncomeDate ? ` ${formatDate(r.nextIncomeDate)}` : ""}: {formatCurrency(r.projectedAfterIncome ?? r.safeToSpend + r.expectedIncome)} · รายรับที่คาดไว้ {formatCurrency(r.expectedIncome)} ยังไม่รวมในยอดใช้ได้ตอนนี้</p> : null}
            <p>
              ยอดเงินโดยประมาณ = ยอดที่บันทึกไว้ {formatCurrency(r.currentBalance)} เมื่อ{" "}
              {new Date(r.balanceAsOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}
              {r.spentSinceBalance > 0 ? ` − ใช้ไปหลังจากนั้น ${formatCurrency(r.spentSinceBalance)}` : ""}
              {r.receivedSinceBalance > 0 ? ` + รับเข้าหลังจากนั้น ${formatCurrency(r.receivedSinceBalance)}` : ""}
            </p>
            <p>
              {r.safeToSpend < 0
                ? `ติดลบเพราะบิลที่ต้องจ่ายรวมเงินสำรอง${r.plannedSavings > 0 ? "และเงินออม" : ""} (${formatCurrency(r.upcomingBills + r.safetyBuffer + r.plannedSavings)}) มากกว่าเงินที่มีตอนนี้ (${formatCurrency(r.liveBalance)}) — ขาดอยู่ ${formatCurrency(Math.abs(r.safeToSpend))}`
                : `คำนวณเมื่อ ${formatDate(toBangkokISODate(calculatedAt))} · สูตร: ยอดเงินโดยประมาณ − บิลและงวดผ่อนที่กำลังจะถึงหรือค้างชำระ − เงินสำรอง${r.plannedSavings > 0 ? " − เงินออมตามแผน" : ""}`}
            </p>
            <Link href="/settings/finance" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-inverse underline">
              <SettingsIcon className="size-4" aria-hidden="true" />อัปเดตยอดเงินจริงและเงินที่กันไว้
            </Link>
          </div>
        </details>
      ) : null}
    </section>
  );
}
