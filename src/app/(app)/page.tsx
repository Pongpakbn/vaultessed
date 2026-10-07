"use client";

// Dashboard — 100% real data for the signed-in user via
// @/lib/data/dashboard (one fetch per table, RLS-scoped). A month
// selector drives this month's metrics (income, expense, balance,
// category share, budget summary); the daily-trend and cash-flow
// charts describe the CURRENT month by nature. While a source runs on
// the demo dataset (no credentials / dev fallback) the banner says so
// — real and mock are never silently blended.

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { TriangleAlert } from "lucide-react";

import { PendingExpenses } from "@/components/dashboard/pending-expenses";
import { RecentExpenses } from "@/components/dashboard/recent-expenses";
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  CAN_FALLBACK_TO_DASHBOARD_MOCK,
  useDashboardSource,
} from "@/hooks/use-dashboard-source";
import { expensesErrorMessage } from "@/hooks/use-expenses-source";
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
import { getBudgetSummaries } from "@/lib/data/budgets";
import {
  isRecurringBillsError,
  payRecurringBill,
} from "@/lib/data/recurring-bills";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  categoryTotals,
  cashFlowSeries,
  type UpcomingBill,
  dailyExpenseSeries,
  monthlySeries,
  monthOpeningBalance,
  recentExpensesInMonth,
  recentMonthOptions,
  totalExpenses,
} from "@/lib/finance-calc";
import { formatCurrency, formatDate, formatMonthLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Expense, ExpenseStatus } from "@/types/finance";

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
function SparseChartNote({ className, text }: { className?: string; text: string }) {
  return (
    <Card className={cn("flex items-center justify-center", className)}>
      <CardContent className="px-6 py-8 text-center">
        <p className="text-sm text-muted-foreground">{text}</p>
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
    applyLocalUpdate,
    switchToMock,
    switchToReal,
  } = useDashboardSource();
  const [actionError, setActionError] = useState<string | null>(null);
  /** id of the pending expense being confirmed/cancelled — blocks
   *  double-clicks and shows the busy row in the widget. */
  const [busyExpenseId, setBusyExpenseId] = useState<string | null>(null);
  /** Pending expense awaiting the cancel-confirmation dialog. */
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  /** Bill occurrence awaiting the "paid" confirmation dialog. */
  const [payingBill, setPayingBill] = useState<UpcomingBill | null>(null);
  const now = useMemo(() => new Date(), []);
  const months = useMemo(() => recentMonthOptions(), []);

  const loading = status === "loading";
  const isDemoMode = mode === "mock";
  const cancellingExpense =
    (data?.pendingExpenses ?? []).find((e) => e.id === cancellingId) ?? null;
  // Demo fallback for one source can only happen in development; the
  // tag marks whichever number then comes from mock data.
  const mockTag = isDemoMode && CAN_FALLBACK_TO_DASHBOARD_MOCK;

  const recentExpenses = useMemo(
    () => recentExpensesInMonth(data?.expenses ?? [], monthStart),
    [data?.expenses, monthStart]
  );

  // Current-month chart series (independent of the month selector —
  // they describe "this month" by nature).
  const dailyData = useMemo(
    () => dailyExpenseSeries(data?.expenses ?? [], now),
    [data?.expenses, now]
  );
  // Anchored to the live balance when Safe to Spend is set up, so the
  // last point is the real balance; otherwise the month starts at 0.
  const liveBalance = data?.safeToSpend?.liveBalance ?? null;
  const cashFlowData = useMemo(() => {
    const incomes = data?.incomes ?? [];
    const expenses = data?.expenses ?? [];
    const opening =
      liveBalance === null
        ? 0
        : monthOpeningBalance(liveBalance, incomes, expenses, now);
    return cashFlowSeries(opening, incomes, expenses, now);
  }, [data?.incomes, data?.expenses, liveBalance, now]);
  const monthlyData = useMemo(
    () => monthlySeries(data?.incomes ?? [], data?.expenses ?? []),
    [data?.incomes, data?.expenses]
  );

  // Pending review actions — real writes wait for the database, then
  // patch the loaded view locally (one month-scoped budget-summary
  // refresh) instead of reloading all seven dashboard queries. Demo
  // mode runs the same view transition minus the database.
  async function setExpenseStatus(id: string, next: ExpenseStatus) {
    if (busyExpenseId) return; // one in-flight review action at a time
    setActionError(null);
    setBusyExpenseId(id);
    try {
      let expenses: Expense[];
      if (mode === "mock") {
        expenses = (data?.expenses ?? []).map((expense) =>
          expense.id === id ? { ...expense, status: next } : expense
        );
      } else {
        const updated = await updateExpense(id, { status: next });
        if (!updated) return; // nothing changed — keep the loaded view
        expenses = (data?.expenses ?? []).map((expense) =>
          expense.id === id ? updated : expense
        );
      }
      const monthKey = monthStart.slice(0, 7);
      applyLocalUpdate((current) => {
        const confirmedMonth = expenses.filter(
          (expense) =>
            expense.status === "confirmed" &&
            expense.expenseDate.slice(0, 7) === monthKey
        );
        const monthlyExpense = totalExpenses(confirmedMonth);
        return {
          ...current,
          expenses,
          pendingExpenses: current.pendingExpenses.filter(
            (expense) => expense.id !== id
          ),
          monthlyExpense,
          monthlyBalance: current.monthlyIncome - monthlyExpense,
          categoryExpense: categoryTotals(confirmedMonth),
        };
      });
      if (mode === "real") {
        // Budget bars also depend on confirmed spend — refresh just
        // the summaries (one query); on failure the patched view stays
        // and the next full load is exact again.
        getBudgetSummaries(monthStart)
          .then((budgetSummary) =>
            applyLocalUpdate((current) => ({ ...current, budgetSummary }))
          )
          .catch(() => {
            /* keep the locally patched view */
          });
      }
    } catch (error) {
      setActionError(expensesErrorMessage(error));
    } finally {
      setBusyExpenseId(null);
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
        {/* Row 0 — month metrics. Numbers first; the safe-to-spend
            setup nudge follows and stays out of the way. */}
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

        {/* Row 1 — safe to spend (pre-computed in the data layer).
            Unconfigured, it renders a slim invitation line. */}
        <SafeToSpendCard
          result={data?.safeToSpend ?? null}
          calculatedAt={now}
          loading={loading}
        />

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

          {/* Row 3 — daily trend (current month), full width */}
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
              className="md:col-span-2 lg:col-span-12"
            />
          )}

          {/* Row 4 — recent expenses + upcoming bills */}
          {loading ? (
            <WidgetSkeleton className="lg:col-span-6" />
          ) : (
            <RecentExpenses
              expenses={recentExpenses}
              className="lg:col-span-6"
            />
          )}
          {loading ? (
            <WidgetSkeleton className="lg:col-span-6" />
          ) : (
            <UpcomingBills
              bills={data?.upcomingBills ?? []}
              onPay={mode === "real" ? setPayingBill : undefined}
              className="lg:col-span-6"
            />
          )}

          {/* Row 5 — cash flow (current month) + pending review */}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-8" />
          ) : cashFlowData.length === 0 ? (
            <SparseChartNote
              className="md:col-span-2 lg:col-span-8"
              text="ยังไม่มีรายรับหรือรายจ่ายที่ยืนยันแล้วในเดือนนี้ — กราฟกระแสเงินสดจะขึ้นเองเมื่อเริ่มบันทึก"
            />
          ) : (
            <CashFlowChart
              data={cashFlowData}
              anchored={liveBalance !== null}
              className="md:col-span-2 lg:col-span-8"
            />
          )}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-4" />
          ) : (
            <PendingExpenses
              expenses={data?.pendingExpenses ?? []}
              busyId={busyExpenseId}
              onConfirm={(id) => void setExpenseStatus(id, "confirmed")}
              onCancel={setCancellingId}
              className="md:col-span-2 lg:col-span-4"
            />
          )}

          {/* Row 6 — budget summary for the selected month */}
          {loading ? (
            <WidgetSkeleton className="md:col-span-2 lg:col-span-12" />
          ) : (data?.budgetSummary ?? []).length === 0 ? (
            <SparseChartNote
              className="md:col-span-2 lg:col-span-12"
              text="ยังไม่ได้ตั้งงบประมาณสำหรับเดือนนี้ — ตั้งได้ที่หน้างบประมาณ"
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
      {/* Paying records a confirmed expense dated today and marks the
          occurrence paid; the full reload then shows the lower balance
          and the bill's next due date. */}
      <ConfirmDeleteDialog
        open={payingBill !== null}
        onOpenChange={(next) => {
          if (!next) setPayingBill(null);
        }}
        title="บันทึกว่าจ่ายบิลแล้ว"
        description={
          payingBill
            ? `บันทึกการจ่าย "${payingBill.name}" งวดวันที่ ${formatDate(
                payingBill.nextDueDate
              )} จำนวน ${formatCurrency(payingBill.amount)} เป็นรายจ่ายของวันนี้ แล้วบิลงวดนี้จะไม่ถูกนับเป็นบิลที่กำลังจะถึงอีก`
            : ""
        }
        confirmLabel="บันทึกว่าจ่ายแล้ว"
        busyLabel="กำลังบันทึก…"
        onConfirm={async () => {
          if (!payingBill) return;
          setActionError(null);
          try {
            await payRecurringBill(payingBill.id, payingBill.nextDueDate);
          } catch (error) {
            setActionError(
              isRecurringBillsError(error) ? error.message : expensesErrorMessage(error)
            );
            throw error; // keep the dialog open
          }
          retryLoad();
        }}
      />
      {/* Cancel needs confirmation — a cancelled expense is only
          recoverable by editing it back on /expenses. */}
      <ConfirmDeleteDialog
        open={cancellingId !== null}
        onOpenChange={(next) => {
          if (!next) setCancellingId(null);
        }}
        title="ยกเลิกรายการนี้"
        description={
          cancellingExpense
            ? `ยกเลิก "${
                cancellingExpense.merchantName ?? "ไม่ระบุร้าน"
              }" จำนวน ${formatCurrency(cancellingExpense.amount)} หรือไม่? รายการที่ยกเลิกแล้วจะไม่ถูกนับในยอดรวม และแก้กลับได้ที่หน้ารายจ่าย`
            : ""
        }
        confirmLabel="ยกเลิกรายการ"
        busyLabel="กำลังยกเลิก…"
        onConfirm={async () => {
          if (!cancellingId) return;
          const id = cancellingId;
          setCancellingId(null);
          await setExpenseStatus(id, "cancelled");
        }}
      />
    </>
  );
}
