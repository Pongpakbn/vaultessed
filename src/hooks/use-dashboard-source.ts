"use client";

// Dashboard source hook: holds the selected month and loads ALL
// dashboard metrics through @/lib/data/dashboard (one fetch per table,
// authenticated + RLS-scoped). Mirrors the other source hooks:
//
//   • real — Supabase via getDashboardData
//   • mock — the demo dataset with identical rules, always labelled
//
// The month selector lives here: switching months reloads the metrics.

import { useMemo, useState, useSyncExternalStore } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDemoAccounts, getDemoTransfers } from "@/lib/demo-accounts";
import { getDemoLedger, subscribeDemoLedger } from "@/lib/demo-ledger";
import { financeKeys, sourceStatus, type SourceStatus } from "@/lib/finance-queries";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Expense, FinancialSettings, Income } from "@/types/finance";
import { accountsTotal } from "@/lib/account-activity";
import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";

import {
  getDashboardData,
  type DashboardData,
} from "@/lib/data/dashboard";
import { getFinancialSettings } from "@/lib/data/financial-settings";
import { billsErrorMessage } from "@/hooks/use-bills-source";
import { budgetsErrorMessage } from "@/hooks/use-budgets-source";
import { expensesErrorMessage } from "@/hooks/use-expenses-source";
import { incomesErrorMessage } from "@/hooks/use-incomes-source";
import { DEMO_INCOME_DAY, demoBudgetSummaries } from "@/lib/demo-finance";
import { currentCycleMonthStart } from "@/lib/payday-cycle";
import { summarizeMonth } from "@/lib/data/dashboard-core";
import { monthKeyOf, toBangkokISODate, upcomingBills } from "@/lib/finance-calc";
import {
  mockRecurringBills,
} from "@/lib/mock-data";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";

export type DashboardMode = "real" | "mock";
export type DashboardStatus = SourceStatus;

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_DASHBOARD_MOCK =
  process.env.NODE_ENV === "development";

/** Maps any data-layer error to a readable Thai message. */
export function dashboardErrorMessage(error: unknown): string {
  // Each mapper checks its own error class; the first match wins.
  return (
    expensesErrorMessage(error) !== describeError(error)
      ? expensesErrorMessage(error)
      : incomesErrorMessage(error) !== describeError(error)
        ? incomesErrorMessage(error)
        : billsErrorMessage(error) !== describeError(error)
          ? billsErrorMessage(error)
          : budgetsErrorMessage(error) !== describeError(error)
            ? budgetsErrorMessage(error)
            : describeError(error)
  );
}

/** The month whose payday cycle contains today (the calendar month while no income day is set). */
function currentMonthStart(now: Date = new Date(), incomeDay: number | null = null): string {
  return incomeDay ? currentCycleMonthStart(toBangkokISODate(now), incomeDay) : `${monthKeyOf(now)}-01`;
}

function sortByNewest<T extends { expenseDate: string; createdAt: string }>(
  rows: T[]
): T[] {
  return [...rows].sort(
    (a, b) =>
      b.expenseDate.localeCompare(a.expenseDate) ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

/** Demo dataset with the exact same rules as the real data layer. */
const DEMO_FINANCIAL_SETTINGS: FinancialSettings = {
  id: "demo-settings",
  userId: MOCK_USER_ID,
  currentBalance: 0,
  balanceAsOf: "2000-01-01T00:00:00+07:00",
  safetyBuffer: 5_000,
  plannedSavings: 3_000,
  incomeDay: DEMO_INCOME_DAY,
  nextIncomeDate: null,
  nextIncomeAmount: 45_000,
  balanceSource: "accounts",
  createdAt: "2000-01-01T00:00:00+07:00",
  updatedAt: "2000-01-01T00:00:00+07:00",
};

function mockDashboardData(monthStart: string, expenses: Expense[] = getDemoLedger().expenses, incomes: Income[] = getDemoLedger().incomes): DashboardData {
  const newest = sortByNewest(expenses);
  const now = new Date();
  const accounts = getDemoAccounts();
  const transfers = getDemoTransfers();
  const today = toBangkokISODate(now);
  const total = accountsTotal(accounts, expenses, incomes, transfers, today, { excludeOffBudget: true });
  const cardAccountIds = new Set(accounts.filter(a => a.kind === "credit_card").map(a => a.id));

  return {
    monthStart,
    ...summarizeMonth(expenses, incomes, monthStart, DEMO_FINANCIAL_SETTINGS.incomeDay),
    pendingExpenses: newest.filter((e) => e.status === "pending"),
    upcomingBills: upcomingBills(mockRecurringBills, now, 4),
    bills: mockRecurringBills,
    budgetSummary: demoBudgetSummaries(monthStart),
    expenses,
    incomes,
    // Sample settings, so the hero card shows what it looks like with real data. The balance comes from the sample
    // accounts (every one has an opening balance), the same source a real user picks in settings.
    financialSettings: DEMO_FINANCIAL_SETTINGS,
    accountsTotal: total,
    safeToSpend: total.status === "ready"
      ? calculateSafeToSpend({
          accountsBalance: { liveBalance: total.total, unplaced: total.ambiguous },
          cardAccountIds,
          currentBalance: DEMO_FINANCIAL_SETTINGS.currentBalance,
          balanceAsOf: DEMO_FINANCIAL_SETTINGS.balanceAsOf,
          safetyBuffer: DEMO_FINANCIAL_SETTINGS.safetyBuffer,
          plannedSavings: DEMO_FINANCIAL_SETTINGS.plannedSavings,
          incomeDay: DEMO_FINANCIAL_SETTINGS.incomeDay,
          nextIncomeDate: null,
          nextIncomeAmount: DEMO_FINANCIAL_SETTINGS.nextIncomeAmount,
          bills: mockRecurringBills,
          expenses,
          incomes,
          now,
        })
      : null,
    accounts,
    transfers,
  };
}

/** Dashboard metrics for the selected month + source state. The page and the bell in the top bar share one load. */
export function useDashboardSource() {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  const { authConfigured } = useAuth();
  const [mode, setMode] = useState<DashboardMode>(authConfigured ? "real" : "mock");
  const queryClient = useQueryClient();
  // Read only (enabled: false): the payday arrives with the dashboard itself, below, or from another page's load.
  const { data: settings } = useQuery({ queryKey: financeKeys.settings, queryFn: getFinancialSettings, enabled: false });
  const incomeDay = mode === "mock" ? DEMO_INCOME_DAY : settings?.incomeDay ?? null;
  // Until the user picks a month, the page follows the current cycle: once the payday is known and today already belongs
  // to the next cycle, that one opens instead.
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const monthStart = pickedMonth ?? currentMonthStart(new Date(), incomeDay);
  const query = useQuery({
    queryKey: financeKeys.dashboard(monthStart),
    queryFn: async () => {
      const dashboard = await getDashboardData(monthStart);
      queryClient.setQueryData(financeKeys.settings, dashboard.financialSettings);
      return dashboard;
    },
    enabled: mode === "real",
    // While another month loads, the page keeps its frame (status is "loading", so the figures are skeletons).
    placeholderData: keepPreviousData,
  });
  const { dataUpdatedAt } = query;
  const lastLoadedAt = useMemo(() => (dataUpdatedAt ? new Date(dataUpdatedAt) : null), [dataUpdatedAt]);

  return {
    mode,
    status: mode === "mock" ? ("ready" as const) : sourceStatus(query),
    monthStart,
    switchMonth: setPickedMonth,
    data: mode === "mock" ? mockDashboardData(monthStart, demo.expenses, demo.incomes) : query.data ?? null,
    lastLoadedAt,
    /** True during any load, including a quiet one behind figures already on screen. */
    refreshing: query.isFetching,
    loadError: query.error ? dashboardErrorMessage(query.error) : null,
    // A refresh already on its way (a save starts one) is joined, not repeated.
    retryLoad: () => { if (mode === "real") void query.refetch({ cancelRefetch: false }); },
    switchToMock: () => setMode("mock"),
    switchToReal: () => setMode("real"),
  };
}
