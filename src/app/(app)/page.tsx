"use client";

// Dashboard — 100% real data for the signed-in user via
// @/lib/data/dashboard (one fetch per table, RLS-scoped). A month
// selector drives this month's metrics (income, expense, balance,
// category share, budget summary); the daily-trend and cash-flow
// charts describe the CURRENT month by nature. While a source runs on
// the demo dataset (no credentials / dev fallback) the banner says so
// — real and mock are never silently blended.

import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";

import { BudgetUsageChart } from "@/components/charts/BudgetUsageChart";
import { CashFlowChart } from "@/components/charts/CashFlowChart";
import { DailyExpenseTrendChart } from "@/components/charts/DailyExpenseTrendChart";
import { ExpenseByCategoryChart } from "@/components/charts/ExpenseByCategoryChart";
import { MonthlyIncomeExpenseChart } from "@/components/charts/MonthlyIncomeExpenseChart";
import { PendingExpenses } from "@/components/dashboard/pending-expenses";
import { RecentExpenses } from "@/components/dashboard/recent-expenses";
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
import {
  CAN_FALLBACK_TO_DASHBOARD_MOCK,
  useDashboardSource,
} from "@/hooks/use-dashboard-source";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { updateExpense } from "@/lib/data/expenses";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { cashFlowSeries, dailyExpenseSeries, monthlySeries } from "@/lib/finance-calc";
import { formatDate, formatMonthLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ExpenseStatus } from "@/types/finance";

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

/** Month picker window: 5 back, current, 1 ahead (newest first). */
function monthOptions(): string[] {
  const now = new Date();
  const options: string[] = [];
  for (let offset = -5; offset <= 1; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    options.push(`${monthKey}-01`);
  }
  return options.reverse();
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
  const [actionError, setActionError] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  const months = useMemo(() => monthOptions(), []);

  const loading = status === "loading";
  const isDemoMode = mode === "mock";
  // Demo fallback for one source can only happen in development; the
  // tag marks whichever number then comes from mock data.
  const mockTag = isDemoMode && CAN_FALLBACK_TO_DASHBOARD_MOCK;

  // Current-month chart series (independent of the month selector —
  // they describe "this month" by nature).
  const dailyData = useMemo(
    () => dailyExpenseSeries(data?.expenses ?? [], now),
    [data?.expenses, now]
  );
  const cashFlowData = useMemo(
    () => cashFlowSeries(0, data?.incomes ?? [], data?.expenses ?? [], now),
    [data?.incomes, data?.expenses, now]
  );
  const monthlyData = useMemo(
    () => monthlySeries(data?.incomes ?? [], data?.expenses ?? []),
    [data?.incomes, data?.expenses]
  );

  // Pending review actions — real writes wait for the database; the
  // list updates only after success (no optimistic update).
  async function setExpenseStatus(id: string, next: ExpenseStatus) {
    setActionError(null);
    try {
      const updated = await updateExpense(id, { status: next });
      if (updated) {
        retryLoad(); // refetch the dashboard after the write confirmed
      }
    } catch (error) {
      setActionError(
        (error as Error).message ??
          "เปลี่ยนสถานะไม่สำเร็จ กรุณาลองอีกครั้ง"
      );
    }
  }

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
            <SelectTrigger className="w-36" aria-label="เลือกเดือน">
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
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 sm:flex-row sm:items-center sm:justify-between dark:text-amber-300">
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
        <div className="mb-4 rounded-lg border border-primary/25 bg-primary-soft/50 px-4 py-3 text-sm text-primary-dark dark:text-primary-foreground/90">
          แสดงข้อมูลจริงจากฐานข้อมูลของคุณ · ยอดรายจ่ายนับเฉพาะรายการที่{" "}
          <span className="font-medium">ยืนยันแล้ว</span> เท่านั้น
        </div>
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

      {actionError ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p className="flex-1">{actionError}</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActionError(null)}
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            ปิด
          </Button>
        </div>
      ) : null}

      <div className="space-y-6">
        {/* Row 0 — safe to spend (pre-computed in the data layer) */}
        <SafeToSpendCard
          result={data?.safeToSpend ?? null}
          calculatedAt={now}
          loading={loading}
        />

        {/* Row 1 — month metrics */}
        <SummaryCards
          monthIncome={data?.monthlyIncome ?? 0}
          monthExpense={data?.monthlyExpense ?? 0}
          monthBalance={data?.monthlyBalance ?? 0}
          incomeMock={mockTag}
          incomeLoading={loading}
          expenseMock={mockTag}
          expenseLoading={loading}
          balanceMock={mockTag}
          balanceLoading={loading}
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
          {/* Row 2 — monthly comparison + category share */}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-8" />
          ) : (
            <MonthlyIncomeExpenseChart
              data={monthlyData}
              className="md:col-span-2 lg:col-span-8"
            />
          )}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-4" />
          ) : (
            <ExpenseByCategoryChart
              data={(data?.categoryExpense ?? []).map(
                ({ category, total }) => ({ category, amount: total })
              )}
              className="md:col-span-2 lg:col-span-4"
            />
          )}

          {/* Row 3 — daily trend (current month), full width */}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
          ) : (
            <DailyExpenseTrendChart
              data={dailyData}
              className="md:col-span-2 lg:col-span-12"
            />
          )}

          {/* Row 4 — recent expenses + upcoming bills */}
          {loading ? (
            <WidgetSkeleton className="lg:col-span-6" />
          ) : (
            <RecentExpenses
              expenses={data?.recentExpenses ?? []}
              className="lg:col-span-6"
            />
          )}
          {loading ? (
            <WidgetSkeleton className="lg:col-span-6" />
          ) : (
            <UpcomingBills
              bills={data?.upcomingBills ?? []}
              className="lg:col-span-6"
            />
          )}

          {/* Row 5 — cash flow (current month) + pending review */}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-8" />
          ) : (
            <CashFlowChart
              data={cashFlowData}
              className="md:col-span-2 lg:col-span-8"
            />
          )}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-4" />
          ) : (
            <PendingExpenses
              expenses={data?.pendingExpenses ?? []}
              onConfirm={(id) => void setExpenseStatus(id, "confirmed")}
              onCancel={(id) => void setExpenseStatus(id, "cancelled")}
              className="md:col-span-2 lg:col-span-4"
            />
          )}

          {/* Row 6 — budget summary for the selected month */}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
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
    </>
  );
}
