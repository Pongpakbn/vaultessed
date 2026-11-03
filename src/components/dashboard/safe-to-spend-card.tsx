"use client";

// Safe-to-spend hero card. The number arrives PRE-COMPUTED from
// @/lib/data/dashboard (never calculated here). States:
//   • result + not loading → full breakdown
//   • result while refreshing → keep showing the last numbers
//   • null + loading        → loading placeholder
//   • null + not loading    → setup state (never fake numbers)

import Link from "next/link";
import {
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Settings2,
} from "lucide-react";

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
  { label: string; icon: typeof ShieldCheck }
> = {
  safe: { label: "ปลอดภัย", icon: ShieldCheck },
  caution: { label: "ควรระวัง", icon: ShieldAlert },
  at_risk: { label: "เสี่ยงเกินงบ", icon: ShieldAlert },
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
    <h2 className="text-h6">ตรวจจุดตัดยอดก่อนคำนวณยอดใช้ได้</h2>
    <p className="text-sm text-muted-foreground">มี {r!.balanceReviewCount} รายการวันเดียวกับยอดเงินจริงที่ตั้งไว้ แต่ยังไม่ทราบเวลาทำรายการ จึงยังยืนยันยอดใช้ได้ไม่ได้</p>
    <Link href="/balance-review" className={buttonVariants({ variant: "outline" })}>ตรวจว่ารวมในยอดตั้งต้นแล้วหรือยัง</Link>
  </CardContent></Card>;

  // Unconfigured: a slim one-line invitation, not a full card — the
  // setup state must not out-rank the user's actual numbers above it.
  if (isSetup) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-4 py-2.5 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <ShieldQuestion className="size-4 shrink-0" />
          ยังไม่ได้ตั้งค่าข้อมูลการเงิน — ตั้งแล้วจะเห็นยอดที่ใช้ได้อย่างปลอดภัยตรงนี้
        </span>
        <Link
          href="/settings/finance"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Settings2 className="size-4" />
          ตั้งค่า
        </Link>
      </div>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">
              ใช้ได้ตอนนี้ หลังกันบิลและเงินสำรอง
              {r?.windowEnd
                ? ` ถึง ${formatDate(r.windowEnd)}`
                : ""}
            </p>
            {isLoading ? (
              <p className="mt-1 text-h2 tabular-nums text-muted-foreground/40">
                ฿ — — —
              </p>
            ) : r ? (
              <p
                className={cn(
                  "mt-1 text-h2 tabular-nums",
                  r.safeToSpend < 0 ? "text-danger-strong" : "text-foreground"
                )}
              >
                {formatCurrency(r.safeToSpend)}
              </p>
            ) : null}
            <p className="mt-0.5 text-xs text-muted-foreground">
              เป็นค่าประมาณจากข้อมูลที่คุณบันทึก ไม่ใช่ยอดเงินจริงจากบัญชีธนาคาร
            </p>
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
              <Settings2 className="size-4" />
              แก้ไขข้อมูล
            </Link>
          </div>
        </div>

        {r ? (
          <>
            <div
              className={`grid grid-cols-1 gap-4 rounded-lg border bg-muted/40 p-3 text-sm sm:grid-cols-2 ${
                r.plannedSavings > 0 ? "xl:grid-cols-4" : "xl:grid-cols-3"
              }`}
            >
              <BreakdownItem label="ยอดเงินโดยประมาณ" amount={r.liveBalance} />
              <BreakdownItem
                label="บิลค้างและบิลที่กำลังจะถึง"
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
            {(r.overdueBills ?? 0) > 0 ? <p className="text-sm text-danger-strong">รวมบิลค้างที่ยังไม่จ่าย {formatCurrency(r.overdueBills!)}</p> : null}
            {r.expectedIncome > 0 ? <p className="rounded-lg bg-muted p-3 text-sm">คาดการณ์หลังรายรับเข้า{r.nextIncomeDate ? ` ${formatDate(r.nextIncomeDate)}` : ""}: {formatCurrency(r.projectedAfterIncome ?? r.safeToSpend + r.expectedIncome)} · รายรับที่คาดไว้ {formatCurrency(r.expectedIncome)} ยังไม่รวมในยอดใช้ได้ตอนนี้</p> : null}
            <p className="text-xs text-muted-foreground">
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
            <p className="text-xs text-muted-foreground">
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
                  )} · สูตร: ยอดเงินโดยประมาณ − บิลค้างและบิลที่กำลังจะถึง − เงินสำรอง${
                    r.plannedSavings > 0 ? " − เงินออมตามแผน" : ""
                  }`}
            </p>
          </>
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
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "break-words font-medium tabular-nums",
          positive && "text-success-strong",
          negative && "text-danger-strong"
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
