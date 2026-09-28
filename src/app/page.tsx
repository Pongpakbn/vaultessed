"use client";

import { useMemo } from "react";

import { BudgetUsageChart } from "@/components/charts/BudgetUsageChart";
import { CashFlowChart } from "@/components/charts/CashFlowChart";
import { DailyExpenseTrendChart } from "@/components/charts/DailyExpenseTrendChart";
import { ExpenseByCategoryChart } from "@/components/charts/ExpenseByCategoryChart";
import { MonthlyIncomeExpenseChart } from "@/components/charts/MonthlyIncomeExpenseChart";
import { PendingExpenses } from "@/components/dashboard/pending-expenses";
import { RecentExpenses } from "@/components/dashboard/recent-expenses";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { UpcomingBills } from "@/components/dashboard/upcoming-bills";
import { PageHeader } from "@/components/layout/page-header";
import { useFinance } from "@/components/providers/finance-provider";
import {
  calculateBalance,
  cashFlowSeries,
  categoryTotals,
  countableExpensesInMonth,
  dailyExpenseSeries,
  incomesInMonth,
  monthlySeries,
  remainingBillsThisMonth,
  sortExpensesByDateDesc,
  totalExpenses,
  totalIncomes,
  upcomingBills,
} from "@/lib/finance-calc";
import { formatDate } from "@/lib/format";

export default function DashboardPage() {
  const { profile, expenses, incomes, bills, budgets, setExpenseStatus } =
    useFinance();
  const now = useMemo(() => new Date(), []);

  const balance = calculateBalance(
    profile.startingBalance,
    expenses,
    incomes
  );
  /** หลังหักบิลประจำที่ยังต้องจ่ายส่วนที่เหลือของเดือนนี้ */
  const safeToSpend = Math.max(
    balance - remainingBillsThisMonth(bills, now),
    0
  );
  const monthExpenses = useMemo(
    () => countableExpensesInMonth(expenses, now),
    [expenses, now]
  );
  const monthIncomeTotal = useMemo(
    () => totalIncomes(incomesInMonth(incomes, now)),
    [incomes, now]
  );
  const monthExpenseTotal = useMemo(
    () => totalExpenses(monthExpenses),
    [monthExpenses]
  );
  const recentExpenses = useMemo(
    () => sortExpensesByDateDesc(expenses).slice(0, 5),
    [expenses]
  );
  const pendingExpenses = useMemo(
    () =>
      sortExpensesByDateDesc(
        expenses.filter((e) => e.status === "pending")
      ),
    [expenses]
  );
  const upcoming = useMemo(() => upcomingBills(bills, now, 4), [bills, now]);

  // Live chart series — derived from the same data as the cards, so
  // every CRUD change is reflected in the charts too.
  const categoryData = useMemo(
    () =>
      categoryTotals(monthExpenses).map(({ category, total }) => ({
        category,
        amount: total,
      })),
    [monthExpenses]
  );
  const dailyData = useMemo(
    () => dailyExpenseSeries(expenses, now),
    [expenses, now]
  );
  const cashFlowData = useMemo(
    () => cashFlowSeries(profile.startingBalance, incomes, expenses, now),
    [profile.startingBalance, incomes, expenses, now]
  );
  const monthlyData = useMemo(
    () => monthlySeries(incomes, expenses),
    [incomes, expenses]
  );
  const budgetData = useMemo(() => {
    const usedByCategory = new Map(
      categoryTotals(monthExpenses).map(({ category, total }) => [
        category,
        total,
      ])
    );
    return budgets.map((budget) => ({
      category: budget.category,
      budget: budget.amount,
      used: usedByCategory.get(budget.category) ?? 0,
    }));
  }, [budgets, monthExpenses]);

  return (
    <>
      <PageHeader
        title="แดชบอร์ด"
        description={`ภาพรวมการเงินของคุณ — ข้อมูลตัวอย่าง ณ ${formatDate(now)}`}
      />

      <div className="space-y-6">
        {/* Row 1 — summary cards */}
        <SummaryCards
          balance={balance}
          monthIncome={monthIncomeTotal}
          monthExpense={monthExpenseTotal}
          safeToSpend={safeToSpend}
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
          {/* Row 2 — monthly comparison (8) + category share (4).
              Monthly totals are computed from real data — the chart
              grows as months accumulate. */}
          <MonthlyIncomeExpenseChart
            data={monthlyData}
            className="md:col-span-2 lg:col-span-8"
          />
          <ExpenseByCategoryChart
            data={categoryData}
            className="md:col-span-2 lg:col-span-4"
          />

          {/* Row 3 — daily trend, full container width */}
          <DailyExpenseTrendChart
            data={dailyData}
            className="md:col-span-2 lg:col-span-12"
          />

          {/* Row 4 — recent expenses + upcoming bills (6/6) */}
          <RecentExpenses
            expenses={recentExpenses}
            className="lg:col-span-6"
          />
          <UpcomingBills bills={upcoming} className="lg:col-span-6" />

          {/* Row 5 — cash flow (8) + pending review (4) */}
          <CashFlowChart
            data={cashFlowData}
            className="md:col-span-2 lg:col-span-8"
          />
          <PendingExpenses
            expenses={pendingExpenses}
            onConfirm={(id) => setExpenseStatus(id, "confirmed")}
            onCancel={(id) => setExpenseStatus(id, "cancelled")}
            className="md:col-span-2 lg:col-span-4"
          />

          {/* Row 6 — budget usage, full container width */}
          <BudgetUsageChart
            data={budgetData}
            className="md:col-span-2 lg:col-span-12"
          />
        </div>
      </div>
    </>
  );
}
