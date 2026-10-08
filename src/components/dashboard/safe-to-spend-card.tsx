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
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { cn } from "@/lib/utils";
import type { SafeToSpendResult } from "@/types/finance";

const STATUS_META: Record<
  SafeToSpendResult["status"],
  { label: string; badgeClass: string; icon: typeof ShieldCheck }
> = {
  safe: {
    label: "ปลอดภัย",
    badgeClass: "bg-success-soft text-success-strong",
    icon: ShieldCheck,
  },
  caution: {
    label: "ควรระวัง",
    badgeClass: "bg-warning-soft text-warning-strong",
    icon: ShieldAlert,
  },
  at_risk: {
    label: "เสี่ยงเกินงบ",
    badgeClass: "bg-danger-soft text-danger-strong",
    icon: ShieldAlert,
  },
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
          className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1 text-sm font-medium text-foreground transition-colors hover:bg-accent"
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
              ใช้ได้อย่างปลอดภัยก่อนรายรับครั้งถัดไป
              {r?.nextIncomeDate && r.nextIncomeDate >= toBangkokISODate(new Date())
                ? ` (${formatDate(r.nextIncomeDate)})`
                : ""}
            </p>
            {isSetup ? (
              <p className="mt-1 text-lg font-semibold">
                ยังไม่ได้ตั้งค่าข้อมูลการเงิน
              </p>
            ) : isLoading ? (
              <p className="mt-1 text-3xl font-bold tabular-nums text-muted-foreground/40">
                ฿ — — —
              </p>
            ) : r ? (
              <p
                className={cn(
                  "mt-1 text-3xl font-bold tabular-nums",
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
            {isSetup ? (
              <Badge className="gap-1 bg-muted text-muted-foreground">
                <ShieldQuestion className="size-3.5" />
                ยังไม่ตั้งค่า
              </Badge>
            ) : isLoading ? (
              <Badge variant="outline">กำลังโหลด…</Badge>
            ) : r ? (
              <Badge className={cn("gap-1", STATUS_META[r.status].badgeClass)}>
                {(() => {
                  const Icon = STATUS_META[r.status].icon;
                  return <Icon className="size-3.5" />;
                })()}
                {STATUS_META[r.status].label}
              </Badge>
            ) : null}
            <Link
              href="/settings/finance"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-sm font-medium transition-colors hover:bg-accent"
            >
              <Settings2 className="size-4" />
              แก้ไขข้อมูล
            </Link>
          </div>
        </div>

        {isSetup ? (
          <p className="text-sm text-muted-foreground">
            กด{" "}
            <Link
              href="/settings/finance"
              className="font-medium text-primary hover:underline"
            >
              ตั้งค่าข้อมูลการเงิน
            </Link>{" "}
            เพื่อกรอกยอดเงินปัจจุบัน เงินสำรอง และรายรับครั้งถัดไป แล้วระบบจะ
            คำนวณยอดที่ใช้ได้อย่างปลอดภัยให้ที่นี่
          </p>
        ) : r ? (
          <>
            <div
              className={`grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm ${
                r.plannedSavings > 0 ? "sm:grid-cols-5" : "sm:grid-cols-4"
              }`}
            >
              <BreakdownItem label="ยอดเงินโดยประมาณ" amount={r.liveBalance} />
              <BreakdownItem
                label="รายรับที่คาดว่าจะเข้า"
                amount={r.expectedIncome}
                positive
              />
              <BreakdownItem
                label="บิลที่กำลังจะถึง"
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
                  )}) มากกว่าเงินที่มีและรายรับที่คาดว่าจะเข้า (${formatCurrency(
                    r.liveBalance + r.expectedIncome
                  )}) — ขาดอยู่ ${formatCurrency(Math.abs(r.safeToSpend))}`
                : `คำนวณเมื่อ ${formatDate(
                    toBangkokISODate(calculatedAt)
                  )} · สูตร: ยอดเงินโดยประมาณ + รายรับที่คาดว่าจะเข้า − บิลที่กำลังจะถึง − เงินสำรอง${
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
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "truncate font-medium tabular-nums",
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
