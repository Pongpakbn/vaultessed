"use client";

// Dashboard — 100% real data for the signed-in user via
// @/lib/data/dashboard (one fetch per table, RLS-scoped). A month
// selector drives monthly reports, including daily trend and cash flow.
// Today's safe-to-spend and upcoming bills live on the recording screen.
// While this source uses the demo dataset, the banner says so
// — real and mock are never silently blended.

import { AlertTriangleIcon, RefreshCwIcon, SignalIcon } from "@pongpakbn/icons";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";

import { RecentExpenses } from "@/components/dashboard/recent-expenses";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { PageHeader } from "@/components/layout/page-header";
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
  dailyExpenseSeries,
  monthlySeries,
  monthKeyOf,
  reportDateForMonth,
  monthOpeningBalance,
  recentExpensesInMonth,
  recentMonthOptions,
} from "@/lib/finance-calc";
import { formatMonthLabel } from "@/lib/format";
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
/** A chart slot with nothing to draw yet: say why and, when there is one, what to do next. */
function SparseChartNote({
  className,
  title,
  description,
  action,
}: {
  className?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className={className}>
      <CardContent>
        <EmptyState size="sm" icon={<SignalIcon className="size-6" />} title={title} description={description} action={action} />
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
    lastLoadedAt,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useDashboardSource();
  /** Bill occurrence awaiting the "paid" confirmation dialog. */
  const [showDetailedReports, setShowDetailedReports] = useState(false);
  const now = useMemo(() => new Date(), []);
  const months = useMemo(() => recentMonthOptions(), []);

  const loading = status === "loading";
  const isDemoMode = mode === "mock";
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
        title="รายงาน"
        description={
          isDemoMode
            ? "สรุปจากรายการที่บันทึก · ข้อมูลตัวอย่าง"
            : "เลือกเดือนเพื่อดูรายรับ รายจ่าย และแนวโน้มของคุณ"
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
          {!isDemoMode ? <Button variant="outline" disabled={loading} onClick={retryLoad} aria-label="โหลดข้อมูลล่าสุด"><RefreshCwIcon className="size-4" aria-hidden="true" /><span className="hidden sm:inline">โหลดล่าสุด</span></Button> : null}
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
          </div>
        }
      />

      {/* Data-source banner — always visible, never silent */}
      {isDemoMode ? (
        <div className="mb-4 flex flex-col gap-2 rounded-container-sm border border-feedback-warning-border/40 bg-feedback-warning-solid/10 px-4 py-3 text-sm text-feedback-warning-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-medium">ตัวอย่างข้อมูล (Demo)</span> — ทั้งหน้า
            รายงานแสดงข้อมูลสมมุติ ไม่ได้เชื่อมต่อฐานข้อมูลจริง
          </p>
          {isSupabaseConfigured ? (
            <Button variant="outline" size="sm" onClick={switchToReal}>
              เชื่อมต่อฐานข้อมูลจริง
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="mb-4 text-xs text-text-secondary">
          ยอดรายจ่ายนับเฉพาะรายการที่ยืนยันแล้ว{lastLoadedAt ? ` · โหลดล่าสุด ${lastLoadedAt.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}` : ""}
        </p>
      )}

      {status === "error" ? (
        <div
          role="alert"
          className="mb-4 flex flex-col gap-2 rounded-container-sm border border-feedback-danger-border/40 bg-feedback-danger-background px-4 py-3 text-sm text-feedback-danger-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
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

          <h2 className="text-heading-sm">รายงานเดือน{monthLabel}</h2>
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
                title="ยังไม่มีข้อมูลเปรียบเทียบรายเดือน"
                description="กราฟจะเริ่มแสดงเมื่อมีข้อมูลตั้งแต่ 2 เดือนขึ้นไป"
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
                title="ยังไม่มีรายจ่ายในหมวดไหนเลย"
                description="ยังไม่มีรายจ่ายที่ยืนยันแล้วในเดือนนี้"
                action={<Link href="/#quick-entry" className={buttonVariants({ variant: "outline", size: "sm" })}>เพิ่มรายการ</Link>}
              />
            ) : (
              <ExpenseByCategoryChart
                data={(data?.categoryExpense ?? []).map(
                  ({ category, total }) => ({ category, amount: total })
                )}
                className="md:col-span-2 lg:col-span-4"
              />
            )}

          </div>
          <section className="space-y-4" aria-label="รายงานเพิ่มเติม">
            <Button variant="outline" aria-expanded={showDetailedReports} aria-controls="detailed-reports" onClick={() => setShowDetailedReports(value => !value)}>
              {showDetailedReports ? "ซ่อนรายงานเพิ่มเติม" : "ดูรายงานเพิ่มเติม"}
            </Button>
            {showDetailedReports ? <div id="detailed-reports" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
            {/* Daily trend (selected month), full width */}
            {loading ? (
              <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
            ) : dailyData.every((point) => point.amount === 0) ? (
              <SparseChartNote
                className="md:col-span-2 lg:col-span-12"
                title="ยังไม่มีรายจ่ายที่ยืนยันแล้วในเดือนนี้"
                description="เริ่มบันทึกแล้วกราฟจะขึ้นที่นี่"
                action={<Link href="/#quick-entry" className={buttonVariants({ variant: "outline", size: "sm" })}>เพิ่มรายการ</Link>}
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
                title="ยังไม่มีรายรับหรือรายจ่ายที่ยืนยันแล้ว"
                description="กราฟกระแสเงินสดจะขึ้นเองเมื่อเริ่มบันทึก"
                action={<Link href="/#quick-entry" className={buttonVariants({ variant: "outline", size: "sm" })}>เพิ่มรายการ</Link>}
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
                title="ยังไม่ได้ตั้งงบประมาณสำหรับเดือนนี้"
                description="ตั้งงบรายหมวดเพื่อดูว่าใช้ไปเท่าไรแล้ว"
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
            </div> : null}
          </section>
        </div>
      ) : null}
    </>
  );
}
