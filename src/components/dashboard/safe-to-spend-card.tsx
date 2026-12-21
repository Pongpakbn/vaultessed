"use client";

// Safe-to-spend hero card. The number arrives PRE-COMPUTED from
// @/lib/data/dashboard (never calculated here). States:
//   • result + not loading → full breakdown
//   • result while refreshing → keep showing the last numbers
//   • null + loading        → loading placeholder
//   • null + not loading    → setup state (never fake numbers)

import { AlertCircleIcon, CheckCircleIcon, InfoIcon, SettingsIcon } from "@pongpakbn/icons";
import { Popover, PopoverContent, PopoverTrigger, SignedAmount } from "@pongpakbn/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

import { SafeToSpendDonut } from "@/components/dashboard/safe-to-spend-donut";
import { ContextMeter } from "@/components/shared/context-meter";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { StatCard } from "@/components/shared/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { dailyPace } from "@/lib/daily-pace";
import type { SafeToSpendResult } from "@/types/finance";

const STATUS_META: Record<
  SafeToSpendResult["status"],
  { label: string; icon: typeof CheckCircleIcon }
> = {
  safe: { label: "ปลอดภัย", icon: CheckCircleIcon },
  caution: { label: "ควรระวัง", icon: AlertCircleIcon },
  at_risk: { label: "เสี่ยงเกินงบ", icon: AlertCircleIcon },
};

function SafeToSpendCardBody({
  stats,
  result,
  calculatedAt,
  loading = false,
  demo = false,
  canSignIn = true,
  accountsMissing = null,
}: {
  result: SafeToSpendResult | null;
  calculatedAt: Date;
  loading?: boolean;
  /** Sample mode cannot save finance settings, so the setup link would lead to a locked page. */
  demo?: boolean;
  /** False when sign-in is not set up in this environment: the demo note then has no login link. */
  canSignIn?: boolean;
  /** Balance source is "accounts" but some accounts have no opening balance yet: names of those accounts. */
  accountsMissing?: string[] | null;
  /** The month-in-numbers StatCards; the bento puts them in the hero's own grid. */
  stats?: ReactNode;
}) {
  const r = result; // narrowed copy for JSX guards below
  const isSetup = !loading && r === null;
  const isLoading = loading && r === null;
  if ((r?.balanceReviewCount ?? 0) > 0 && r?.balanceSource !== "accounts") return <Card><CardContent className="space-y-3">
    <h2 className="text-heading-sm">ตรวจอีก {r!.balanceReviewCount} รายการเพื่อดูเงินใช้ได้</h2>
    <p className="text-sm text-text-secondary">รายการเหล่านี้เกิดวันเดียวกับที่ตรวจยอด แต่ยังไม่ทราบว่าเกิดก่อนหรือหลังเวลานั้น เลือกว่าแต่ละรายการรวมอยู่ในยอดแล้วหรือยัง เพื่อป้องกันการนับเงินซ้ำ</p>
    <Link href="/balance-review" className={buttonVariants({ variant: "outline" })}>ตรวจรายการที่ยังไม่ชัดเจน</Link>
  </CardContent></Card>;

  if (isSetup && accountsMissing?.length) return <section aria-label="เงินที่ยังใช้ได้" className="space-y-4 rounded-container-md border bg-surface-card p-4 sm:p-5 text-text-primary">
    <h2 className="flex items-center gap-2 text-heading-sm"><InfoIcon className="size-4 shrink-0 text-text-brand" aria-hidden="true" />ตั้งยอดตั้งต้นอีก {accountsMissing.length} บัญชี</h2>
    <p className="text-sm text-text-secondary">ตอนนี้ใช้ยอดรวมจากบัญชี จึงต้องมียอดตั้งต้นครบทุกบัญชี ยังขาด: {accountsMissing.join(", ")}</p>
    <Link href="/wallet?view=manage" className={buttonVariants({ variant: "outline" })}>ไปตั้งยอดที่หน้าบัญชี</Link>
  </section>;

  // Setup explains why no spendable amount is shown; never substitute
  // recorded monthly cash flow for an actual balance checkpoint.
  if (isSetup) {
    return (
      <section aria-label="เงินที่ยังใช้ได้" className="space-y-4 rounded-container-md border bg-surface-card p-4 sm:p-5 text-text-primary">
        <h2 className="flex items-center gap-2 text-heading-sm"><InfoIcon className="size-4 shrink-0 text-text-brand" aria-hidden="true" />เงินที่ยังใช้ได้</h2>
        <p className="text-sm text-text-secondary">ระบุยอดเงินจริงและเงินที่ต้องกันไว้ แล้วดูได้ทันทีว่าเหลือใช้ได้ประมาณเท่าไร</p>
        {demo ? (
          canSignIn
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login is a route handler that redirects off-site
            ? <p className="text-sm text-text-secondary">โหมดตัวอย่างตั้งยอดเงินจริงไม่ได้ <a href="/auth/login?next=/settings/finance" className="text-text-link underline">เข้าสู่ระบบ</a> แล้วตั้งยอดเงิน การ์ดนี้จะคำนวณเงินที่ใช้ได้ให้</p>
            : <p className="text-sm text-text-secondary">โหมดตัวอย่างตั้งยอดเงินจริงไม่ได้ (ยังไม่ได้ตั้งค่าการเข้าสู่ระบบในสภาพแวดล้อมนี้)</p>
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
      <section aria-label="เงินที่ยังใช้ได้" aria-busy="true" className="space-y-4 rounded-container-md border bg-surface-card p-4 sm:p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-10 w-44" />
      </section>
    );
  }

  // What is held back from the balance, in the order the formula takes it away.
  const reserved = r ? [
    { label: "บิลและงวดผ่อน", amount: r.upcomingBills },
    { label: "เงินสำรอง", amount: r.safetyBuffer },
    ...(r.plannedSavings > 0 ? [{ label: "เงินออมตามแผน", amount: r.plannedSavings }] : []),
  ] : [];
  const pace = r ? dailyPace(r.safeToSpend, r.windowEnd, toBangkokISODate(calculatedAt)) : null;
  const StatusIcon = r ? STATUS_META[r.status].icon : CheckCircleIcon;
  const until = r?.windowEnd ? formatDate(r.windowEnd) : null;

  return (
    // Tiles for the page's bento grid (the page owns the grid): the amount, the month's StatCards, then the calculation donut.
    <>
      <StatCard
        tone="inverse"
        className="col-span-2 h-full sm:col-span-1 lg:col-span-3"
        label="เงินที่ใช้ได้ตอนนี้"
        icon={r ? <StatusIcon className="size-4" aria-hidden="true" /> : undefined}
        value={r ? <RollingCounter value={r.safeToSpend} /> : "—"}
        hint={r ? (
          <>
            {r.safeToSpend < 0 ? `ขาดอยู่ ${formatCurrency(Math.abs(r.safeToSpend))} เมื่อรวมบิลและเงินที่กันไว้`
              : pace !== null ? `เฉลี่ยวันละ ${formatCurrency(pace)}${until ? ` ถึง ${until}` : ""}`
              : until ? `คิดถึง ${until}` : null}
            {(r.pendingExpenseCount ?? 0) > 0 ? (
              <span className="mt-1 block">มีรายการรอยืนยัน {r.pendingExpenseCount} รายการ ({formatCurrency(r.pendingExpenseTotal ?? 0)}) ยังไม่หักจากยอดนี้</span>
            ) : null}
          </>
        ) : undefined}
      />
      {stats}

      {/* Right: the calculation as a donut; how it is worked out sits behind an info popover (tap works on touch, unlike hover). */}
      {r ? (
        <section aria-label="การคำนวณเงินที่ใช้ได้" className="flex min-w-0 flex-col rounded-container-md border bg-surface-card p-4 text-text-primary col-span-2 lg:col-span-3 lg:row-span-2 sm:p-5">
          <CardHeader className="p-0 pb-4"><CardTitle>การคำนวณ</CardTitle><CardDescription>เงินที่ใช้ได้เทียบกับที่กันไว้</CardDescription></CardHeader>
          {/* On a phone the proportions read better as one bar; the donut below still carries the full breakdown. Tones follow the donut's slice colours in order, so the two read as one. */}
          <ContextMeter className="mb-4 sm:hidden" label="สัดส่วนเงินที่ใช้ได้เทียบกับที่กันไว้" segments={[
            { id: "spendable", label: "ใช้ได้", value: Math.max(r.safeToSpend, 0), tone: "brand" },
            { id: "bills", label: "บิลและงวดผ่อน", value: r.upcomingBills, tone: "success" },
            { id: "buffer", label: "เงินสำรอง", value: r.safetyBuffer, tone: "warning" },
            ...(r.plannedSavings > 0 ? [{ id: "savings", label: "เงินออมตามแผน", value: r.plannedSavings, tone: "danger" as const }] : []),
          ]} />
          <div className="min-h-0 flex-1">
          <SafeToSpendDonut
            parts={[{ label: "ใช้ได้", amount: Math.max(r.safeToSpend, 0) }, ...reserved]}
            centerLabel={r.safeToSpend < 0 ? "ขาด" : "ใช้ได้"}
            centerValue={formatCurrency(Math.abs(r.safeToSpend))}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
                <span className="flex items-center gap-0.5 whitespace-nowrap">
                  ยอดเงินโดยประมาณ
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="ยอดนี้คำนวณอย่างไร"><InfoIcon className="size-4" aria-hidden="true" /></Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-80 p-4">
                      <h3 className="mb-2 text-sm font-medium">ยอดนี้คำนวณอย่างไร</h3>
                      <p className="mb-2 text-xs text-text-secondary">ค่าประมาณจากข้อมูลที่บันทึก ไม่ใช่ยอดจากบัญชีธนาคาร</p>
                  <div className="space-y-2 text-sm text-text-secondary">
                    {(r.overdueBills ?? 0) > 0 ? <p className="text-sm text-text-primary">รวมบิลและงวดผ่อนค้างที่ยังไม่จ่าย {formatCurrency(r.overdueBills!)}</p> : null}
                    {(r.pendingExpenseCount ?? 0) > 0 ? <p className="text-sm text-feedback-warning-foreground">มีรายการรอยืนยัน {r.pendingExpenseCount} รายการ ({formatCurrency(r.pendingExpenseTotal ?? 0)}) ยังไม่หักจากยอดนี้</p> : null}
                    {r.expectedIncome > 0 ? <p className="rounded-container-sm bg-background-subtle p-3 text-sm text-text-primary">คาดการณ์หลังรายรับเข้า{r.nextIncomeDate ? ` ${formatDate(r.nextIncomeDate)}` : ""}: {formatCurrency(r.projectedAfterIncome ?? r.safeToSpend + r.expectedIncome)} · รายรับที่คาดไว้ {formatCurrency(r.expectedIncome)} ยังไม่รวมในยอดใช้ได้ตอนนี้</p> : null}
                    {r.balanceSource === "accounts" ? <p>
                      ยอดเงินโดยประมาณ = ยอดรวมทุกบัญชีของคุณ (ยอดตั้งต้น + รายการที่ระบุบัญชี + เงินโอน) บัตรเครดิตที่ติดลบทำให้ยอดนี้ลดลง
                      {(r.unplacedEntries ?? 0) > 0 ? <> · มี {r.unplacedEntries} รายการที่ยังไม่ระบุบัญชีและยังไม่นับ <Link href="/expenses?account=none" className="text-text-link underline">ระบุบัญชี</Link></> : null}
                    </p> : <p>
                      ยอดเงินโดยประมาณ = ยอดที่บันทึกไว้ {formatCurrency(r.currentBalance)} เมื่อ{" "}
                      {new Date(r.balanceAsOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}
                      {r.spentSinceBalance > 0 ? ` − ใช้ไปหลังจากนั้น ${formatCurrency(r.spentSinceBalance)}` : ""}
                      {r.receivedSinceBalance > 0 ? ` + รับเข้าหลังจากนั้น ${formatCurrency(r.receivedSinceBalance)}` : ""}
                    </p>}
                    <p>
                      {r.safeToSpend < 0
                        ? `ติดลบเพราะบิลที่ต้องจ่ายรวมเงินสำรอง${r.plannedSavings > 0 ? "และเงินออม" : ""} (${formatCurrency(r.upcomingBills + r.safetyBuffer + r.plannedSavings)}) มากกว่าเงินที่มีตอนนี้ (${formatCurrency(r.liveBalance)}) — ขาดอยู่ ${formatCurrency(Math.abs(r.safeToSpend))}`
                        : `คำนวณเมื่อ ${formatDate(toBangkokISODate(calculatedAt))} · สูตร: ยอดเงินโดยประมาณ − บิลและงวดผ่อนที่กำลังจะถึงหรือค้างชำระ − เงินสำรอง${r.plannedSavings > 0 ? " − เงินออมตามแผน" : ""}`}
                    </p>
                    <Link href="/settings/finance" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link underline">
                      <SettingsIcon className="size-4" aria-hidden="true" />อัปเดตยอดเงินจริงและเงินที่กันไว้
                    </Link>
                  </div>
                    </PopoverContent>
                  </Popover>
                </span>
                <span className="font-medium tabular-nums"><SignedAmount sign="auto" amount={r.liveBalance} /></span>
              </div>
            }
          />
          </div>
        </section>
      ) : null}
    </>
  );
}

/** True when the amount tile and the donut column are drawn; the page widens its other tiles when they are not. */
export function hasSafeToSpendHero(r: Parameters<typeof SafeToSpendCardBody>[0]["result"]): boolean {
  return r !== null && !((r.balanceReviewCount ?? 0) > 0 && r.balanceSource !== "accounts");
}

/** Grid items for the home page's bento: hero tile, the stats it is given, the calculation donut. States without a hero take a full row, then the stats. */
export function SafeToSpendCard(props: Parameters<typeof SafeToSpendCardBody>[0]) {
  const hasHero = hasSafeToSpendHero(props.result);
  if (hasHero) return <SafeToSpendCardBody {...props} />;
  const { stats, ...rest } = props;
  return <><div className="col-span-2 sm:col-span-2 lg:col-span-12"><SafeToSpendCardBody {...rest} /></div>{stats}</>;
}
