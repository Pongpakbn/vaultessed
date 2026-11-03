"use client";

// Dashboard — 100% real data for the signed-in user via
// @/lib/data/dashboard (one fetch per table, RLS-scoped). A month
// selector drives monthly reports, including daily trend and cash flow.
// Safe to Spend and upcoming bills describe today. While a source runs on
// the demo dataset (no credentials / dev fallback) the banner says so
// — real and mock are never silently blended.

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, Inbox, TriangleAlert } from "lucide-react";

import { RecentExpenses } from "@/components/dashboard/recent-expenses";
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
import { BillPaymentDialog } from "@/components/bills/bill-payment-dialog";
import {
  CAN_FALLBACK_TO_DASHBOARD_MOCK,
  useDashboardSource,
} from "@/hooks/use-dashboard-source";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  cashFlowSeries,
  type UpcomingBill,
  dailyExpenseSeries,
  monthlySeries,
  monthKeyOf,
  reportDateForMonth,
  monthOpeningBalance,
  recentExpensesInMonth,
  recentMonthOptions,
} from "@/lib/finance-calc";
import { formatDate, formatMonthLabel } from "@/lib/format";
import { PENDING_HREF } from "@/lib/navigation";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

// recharts is the heaviest dependency in the app — each chart loads in
// its own lazily-fetched chunk with the widget skeleton (same grid
// span as its final position) as placeholder, keeping the library out
// of the dashboard's initial bundle.
const MonthlyIncomeExpenseChart = dynamic(
  () =>
    import("@/components/charts/MonthlyIncomeExpenseChart").then(
      (m) => m.MonthlyIncomeExpenseChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="md:col-span-2 lg:col-span-8" /> }
);
const ExpenseByCategoryChart = dynamic(
  () =>
    import("@/components/charts/ExpenseByCategoryChart").then(
      (m) => m.ExpenseByCategoryChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="md:col-span-2 lg:col-span-4" /> }
);
const DailyExpenseTrendChart = dynamic(
  () =>
    import("@/components/charts/DailyExpenseTrendChart").then(
      (m) => m.DailyExpenseTrendChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="md:col-span-2 lg:col-span-12" /> }
);
const CashFlowChart = dynamic(
  () =>
    import("@/components/charts/CashFlowChart").then((m) => m.CashFlowChart),
  { ssr: false, loading: () => <WidgetSkeleton className="md:col-span-2 lg:col-span-8" /> }
);
const BudgetUsageChart = dynamic(
  () =>
    import("@/components/charts/BudgetUsageChart").then(
      (m) => m.BudgetUsageChart
    ),
  { ssr: false, loading: () => <WidgetSkeleton className="md:col-span-2 lg:col-span-12" /> }
);

/** Placeholder card shown while a widget's data loads. */
function WidgetSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("h-full", className)}>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

/** Slim note shown instead of a chart whose data is not there yet —
 *  an honest hint beats an empty plot area. */
function SparseChartNote({ className, text, action }: { className?: string; text: string; action?: React.ReactNode }) {
  return (
    <Card className={cn("flex items-center justify-center", className)}>
      <CardContent className="px-6 py-8 text-center">
        <p className="text-sm text-muted-foreground">{text}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const {
    mode,
    status,
    monthStart,
    switchMonth,
    data,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useDashboardSource();
  /** Bill occurrence awaiting the "paid" confirmation dialog. */
  const [payingBill, setPayingBill] = useState<UpcomingBill | null>(null);
  const now = useMemo(() => new Date(), []);
  const months = useMemo(() => recentMonthOptions(), []);

  const loading = status === "loading";
  const isDemoMode = mode === "mock";
  const pendingCount = data?.pendingExpenses.length ?? 0;
  // Demo fallback for one source can only happen in development; the
  // tag marks whichever number then comes from mock data.
  const mockTag = isDemoMode && CAN_FALLBACK_TO_DASHBOARD_MOCK;

  const recentExpenses = useMemo(
    () => recentExpensesInMonth(data?.expenses ?? [], monthStart),
    [data?.expenses, monthStart]
  );

  // Historical reports include the whole month; current reports stop today.
  const isCurrentMonth = monthStart.slice(0, 7) === monthKeyOf(now);
  const reportDate = useMemo(
    () => reportDateForMonth(monthStart, now),
    [monthStart, now]
  );
  const monthLabel = formatMonthLabel(monthStart.slice(0, 7));
  const dailyData = useMemo(
    () => dailyExpenseSeries(data?.expenses ?? [], reportDate),
    [data?.expenses, reportDate]
  );
  // Anchored to the live balance when Safe to Spend is set up, so the
  // last point is the real balance; otherwise the month starts at 0.
  const liveBalance = isCurrentMonth && !data?.safeToSpend?.balanceReviewCount ? data?.safeToSpend?.liveBalance ?? null : null;
  const cashFlowData = useMemo(() => {
    const incomes = data?.incomes ?? [];
    const expenses = data?.expenses ?? [];
    const opening =
      liveBalance === null
        ? 0
        : monthOpeningBalance(liveBalance, incomes, expenses, reportDate);
    return cashFlowSeries(opening, incomes, expenses, reportDate);
  }, [data?.incomes, data?.expenses, liveBalance, reportDate]);
  const monthlyData = useMemo(
    () => monthlySeries(data?.incomes ?? [], data?.expenses ?? []),
    [data?.incomes, data?.expenses]
  );

  return (
    <>
      <PageHeader
        title="แดชบอร์ด"
        description={
          isDemoMode
            ? `ภาพรวมการเงินของคุณ — ข้อมูลตัวอย่าง ณ ${formatDate(now)}`
            : `ภาพรวมการเงินของคุณ ณ ${formatDate(now)}`
        }
        action={
          <Select
            value={monthStart}
            onValueChange={(value) => switchMonth(String(value))}
            items={months.map((m) => ({
              value: m,
              label: formatMonthLabel(m.slice(0, 7)),
            }))}
          >
            <SelectTrigger className="w-36" aria-label="เลือกเดือนสำหรับรายงาน">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m} value={m}>
                  {formatMonthLabel(m.slice(0, 7))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {/* Data-source banner — always visible, never silent */}
      {isDemoMode ? (
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-strong sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-medium">ตัวอย่างข้อมูล (Demo)</span> — ทั้งหน้า
            แดชบอร์ดแสดงข้อมูลสมมุติ ไม่ได้เชื่อมต่อฐานข้อมูลจริง
          </p>
          {isSupabaseConfigured ? (
            <Button variant="outline" size="sm" onClick={switchToReal}>
              เชื่อมต่อฐานข้อมูลจริง
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="mb-4 text-xs text-muted-foreground">
          แสดงข้อมูลจริงจากฐานข้อมูลของคุณ · ยอดรายจ่ายนับเฉพาะรายการที่ยืนยันแล้วเท่านั้น
        </p>
      )}

      {status === "error" ? (
        <div
          role="alert"
          className="mb-4 flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>โหลดข้อมูลแดชบอร์ดไม่สำเร็จ: {loadError}</span>
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={retryLoad}>
              ลองใหม่
            </Button>
            {CAN_FALLBACK_TO_DASHBOARD_MOCK ? (
              <Button variant="ghost" size="sm" onClick={switchToMock}>
                ใช้ตัวอย่าง (Dev)
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {status !== "error" ? (
        <div className="space-y-6">
          {/* The review queue lives on /pending; the dashboard only says
              when it has something in it. */}
          {!loading && pendingCount > 0 ? (
            <div className="flex flex-col gap-3 rounded-xl bg-warning-soft px-4 py-3 text-warning-strong ring-1 ring-current/20 ring-inset sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-3">
                <Inbox className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-medium">
                    มี {pendingCount} รายการรอตรวจสอบ
                  </span>
                  <span className="block text-xs">
                    ยังไม่นับในยอดรายจ่ายจนกว่าจะยืนยัน
                  </span>
                </span>
              </p>
              <Link
                href={PENDING_HREF}
                prefetch
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 self-start sm:self-auto")}
              >
                ตรวจสอบรายการ
                <ArrowRight className="size-4" />
              </Link>
            </div>
          ) : null}

          <section aria-labelledby="live-summary-title" className="space-y-4">
            <h2 id="live-summary-title" className="text-h6">
              สถานะ ณ วันนี้ · {formatDate(now)}
            </h2>
            <SafeToSpendCard result={data?.safeToSpend ?? null} calculatedAt={now} loading={loading} />
            {loading ? <WidgetSkeleton /> : (
              <UpcomingBills bills={data?.upcomingBills ?? []} onPay={mode === "real" ? setPayingBill : undefined} />
            )}
          </section>

          <h2 className="text-h6">รายงานเดือน{monthLabel}</h2>
          <SummaryCards
            monthIncome={data?.monthlyIncome ?? 0}
            monthExpense={data?.monthlyExpense ?? 0}
            monthGrossExpense={data?.monthlyGrossExpense}
            monthRefund={data?.monthlyRefund}
            monthBalance={data?.monthlyBalance ?? 0}
            incomeFlow={data?.incomeFlow ?? null}
            expenseFlow={data?.expenseFlow ?? null}
            periodLabel={monthLabel}
            mock={mockTag}
            loading={loading}
          />
          {loading ? <WidgetSkeleton /> : <RecentExpenses expenses={recentExpenses} />}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
            {/* Row 2 — monthly comparison + category share */}
            {loading ? (
              <WidgetSkeleton className="md:col-span-2 lg:col-span-8" />
            ) : monthlyData.length < 2 ? (
              <SparseChartNote
                className="md:col-span-2 lg:col-span-8"
                text="กราฟเปรียบเทียบรายเดือนจะเริ่มแสดงเมื่อมีข้อมูลตั้งแต่ 2 เดือนขึ้นไป"
              />
            ) : (
              <MonthlyIncomeExpenseChart
                data={monthlyData}
                className="md:col-span-2 lg:col-span-8"
              />
            )}
            {loading ? (
              <WidgetSkeleton className="md:col-span-2 lg:col-span-4" />
            ) : (data?.categoryExpense ?? []).length === 0 ? (
              <SparseChartNote
                className="md:col-span-2 lg:col-span-4"
                text="ยังไม่มีค่าใช้จ่ายในหมวดไหนเลยในเดือนนี้"
              />
            ) : (
              <ExpenseByCategoryChart
                data={(data?.categoryExpense ?? []).map(
                  ({ category, total }) => ({ category, amount: total })
                )}
                className="md:col-span-2 lg:col-span-4"
              />
            )}

            {/* Daily trend (selected month), full width */}
            {loading ? (
              <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
            ) : dailyData.every((point) => point.amount === 0) ? (
              <SparseChartNote
                className="md:col-span-2 lg:col-span-12"
                text="ยังไม่มีรายจ่ายที่ยืนยันแล้วในเดือนนี้ — เริ่มบันทึกแล้วกราฟจะขึ้นที่นี่"
              />
            ) : (
              <DailyExpenseTrendChart
                data={dailyData}
                periodLabel={monthLabel}
                className="md:col-span-2 lg:col-span-12"
              />
            )}

            {/* Cash flow (selected month), full width */}
            {loading ? (
              <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
            ) : cashFlowData.length === 0 ? (
              <SparseChartNote
                className="md:col-span-2 lg:col-span-12"
                text="ยังไม่มีรายรับหรือรายจ่ายที่ยืนยันแล้วในเดือนนี้ — กราฟกระแสเงินสดจะขึ้นเองเมื่อเริ่มบันทึก"
              />
            ) : (
              <CashFlowChart
                data={cashFlowData}
                periodLabel={monthLabel}
                anchored={liveBalance !== null}
                className="md:col-span-2 lg:col-span-12"
              />
            )}

            {/* Row 6 — budget summary for the selected month */}
            {loading ? (
              <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
            ) : (data?.budgetSummary ?? []).length === 0 ? (
              <SparseChartNote
                className="md:col-span-2 lg:col-span-12"
                text="ยังไม่ได้ตั้งงบประมาณสำหรับเดือนนี้"
                action={<Link href="/budgets" className={buttonVariants({ variant: "outline", size: "sm" })}>ตั้งงบประมาณ</Link>}
              />
            ) : (
              <BudgetUsageChart
                data={(data?.budgetSummary ?? []).map((summary) => ({
                  category: summary.category,
                  budget: summary.budgetAmount,
                  used: summary.spentAmount,
                }))}
                className="md:col-span-2 lg:col-span-12"
              />
            )}
          </div>
        </div>
      ) : null}
      {payingBill ? <BillPaymentDialog key={payingBill.id + payingBill.nextDueDate}
        bill={payingBill} dueDate={payingBill.nextDueDate} demo={mode === "mock"}
        onClose={() => setPayingBill(null)} onSaved={() => { notify.success("บันทึกจ่ายแล้ว"); retryLoad(); }} /> : null}
    </>
  );
}
