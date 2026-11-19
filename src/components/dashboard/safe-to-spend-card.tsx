"use client";

// Safe-to-spend hero card. The number arrives PRE-COMPUTED from
// @/lib/data/dashboard (never calculated here). States:
//   • result + not loading → full breakdown
//   • result while refreshing → keep showing the last numbers
//   • null + loading        → loading placeholder
//   • null + not loading    → setup state (never fake numbers)

import { AlertCircleIcon, CheckCircleIcon, InfoIcon, SettingsIcon } from "@pongpakbn/icons";
import Link from "next/link";

import { SignedAmount } from "@/components/shared/signed-amount";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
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
}: {
  result: SafeToSpendResult | null;
  calculatedAt: Date;
  loading?: boolean;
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
        <h3 className="flex items-center gap-2 font-medium"><InfoIcon className="size-5 shrink-0 text-text-brand" aria-hidden="true" />เงินที่ยังใช้ได้</h3>
        <p className="text-sm text-text-secondary">ระบุยอดเงินจริงและเงินที่ต้องกันไว้ แล้วดูได้ทันทีว่าเหลือใช้ได้ประมาณเท่าไร</p>
        <Link
          href="/settings/finance"
          className={buttonVariants({ variant: "outline" })}
        >
          <SettingsIcon className="size-4" />
          เริ่มตั้งค่าการเงิน
        </Link>
      </section>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-text-secondary">
              คุณยังใช้ได้ประมาณ หลังกันภาระและเงินที่ต้องเก็บไว้
              {r?.windowEnd
                ? ` ถึง ${formatDate(r.windowEnd)}`
                : ""}
            </p>
            {isLoading ? (
              <p className="mt-1 text-heading-xl tabular-nums text-text-secondary/40">
                ฿ — — —
              </p>
            ) : r ? (
              <p
                className={cn(
                  "mt-1 text-heading-xl tabular-nums",
                  r.safeToSpend < 0 ? "text-feedback-danger-foreground" : "text-text-primary"
                )}
              >
                {formatCurrency(r.safeToSpend)}
              </p>
            ) : null}
            <p className="mt-0.5 text-xs text-text-secondary">
              เป็นค่าประมาณจากข้อมูลที่คุณบันทึก ไม่ใช่ยอดเงินจริงจากบัญชีธนาคาร
            </p>
            {r ? <p className="mt-2 text-xs text-text-secondary">อ้างอิงยอดที่อัปเดต {new Date(r.balanceAsOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}</p> : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isLoading ? (
              <Badge variant="outline">กำลังโหลด…</Badge>
            ) : r ? (
              <StatusBadge
                tone={SAFE_TO_SPEND_TONE[r.status]}
                icon={STATUS_META[r.status].icon}
              >
                {STATUS_META[r.status].label}
              </StatusBadge>
            ) : null}
            <Link
              href="/settings/finance"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <SettingsIcon className="size-4" />
              แก้ไขข้อมูล
            </Link>
          </div>
        </div>

        {r ? (
          <details className="border-t pt-3">
            <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-link">ยอดนี้คำนวณอย่างไร</summary>
            <div
              className={`grid grid-cols-1 gap-4 rounded-container-sm border bg-background-subtle/40 p-3 text-sm sm:grid-cols-2 ${
                r.plannedSavings > 0 ? "xl:grid-cols-4" : "xl:grid-cols-3"
              }`}
            >
              <BreakdownItem label="ยอดเงินโดยประมาณ" amount={r.liveBalance} />
              <BreakdownItem
                label="บิลและงวดผ่อนที่ต้องกันเงิน"
                amount={r.upcomingBills}
                negative
              />
              <BreakdownItem
                label="เงินสำรองขั้นต่ำ"
                amount={r.safetyBuffer}
                negative
              />
              {r.plannedSavings > 0 ? (
                <BreakdownItem
                  label="เงินออมตามแผน"
                  amount={r.plannedSavings}
                  negative
                />
              ) : null}
            </div>
            {(r.overdueBills ?? 0) > 0 ? <p className="text-sm text-feedback-danger-foreground">รวมบิลและงวดผ่อนค้างที่ยังไม่จ่าย {formatCurrency(r.overdueBills!)}</p> : null}
            {r.expectedIncome > 0 ? <p className="rounded-container-sm bg-background-subtle p-3 text-sm">คาดการณ์หลังรายรับเข้า{r.nextIncomeDate ? ` ${formatDate(r.nextIncomeDate)}` : ""}: {formatCurrency(r.projectedAfterIncome ?? r.safeToSpend + r.expectedIncome)} · รายรับที่คาดไว้ {formatCurrency(r.expectedIncome)} ยังไม่รวมในยอดใช้ได้ตอนนี้</p> : null}
            <p className="text-xs text-text-secondary">
              ยอดเงินโดยประมาณ = ยอดที่บันทึกไว้ {formatCurrency(r.currentBalance)} เมื่อ{" "}
              {formatDate(toBangkokISODate(new Date(r.balanceAsOf)))}
              {r.spentSinceBalance > 0
                ? ` − ใช้ไปหลังจากนั้น ${formatCurrency(r.spentSinceBalance)}`
                : ""}
              {r.receivedSinceBalance > 0
                ? ` + รับเข้าหลังจากนั้น ${formatCurrency(r.receivedSinceBalance)}`
                : ""}
              {" · "}
              <Link href="/settings/finance" className="underline">
                อัปเดตยอดจริง
              </Link>
            </p>
            <p className="text-xs text-text-secondary">
              {r.safeToSpend < 0
                ? `ติดลบเพราะบิลที่ต้องจ่ายรวมเงินสำรอง${
                    r.plannedSavings > 0 ? "และเงินออม" : ""
                  } (${formatCurrency(
                    r.upcomingBills + r.safetyBuffer + r.plannedSavings
                  )}) มากกว่าเงินที่มีตอนนี้ (${formatCurrency(
                    r.liveBalance
                  )}) — ขาดอยู่ ${formatCurrency(Math.abs(r.safeToSpend))}`
                : `คำนวณเมื่อ ${formatDate(
                    toBangkokISODate(calculatedAt)
                  )} · สูตร: ยอดเงินโดยประมาณ − บิลและงวดผ่อนที่กำลังจะถึงหรือค้างชำระ − เงินสำรอง${
                    r.plannedSavings > 0 ? " − เงินออมตามแผน" : ""
                  }`}
            </p>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}

function BreakdownItem({
  label,
  amount,
  positive = false,
  negative = false,
}: {
  label: string;
  amount: number;
  positive?: boolean;
  negative?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-text-secondary">{label}</p>
      <p
        className={cn(
          "break-words font-medium tabular-nums",
          positive && "text-feedback-success-foreground",
          negative && "text-feedback-danger-foreground"
        )}
      >
        <SignedAmount
          sign={negative ? "−" : positive ? "+" : ""}
          amount={amount}
        />
      </p>
    </div>
  );
}
