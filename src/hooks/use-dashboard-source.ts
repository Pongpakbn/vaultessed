"use client";

// Dashboard source hook: holds the selected month and loads ALL
// dashboard metrics through @/lib/data/dashboard (one fetch per table,
// authenticated + RLS-scoped). Mirrors the other source hooks:
//
//   • real — Supabase via getDashboardData
//   • mock — the demo dataset with identical rules, always labelled
//
// The month selector lives here: switching months reloads the metrics.

import { useEffect, useState } from "react";

import {
  getDashboardData,
  type DashboardData,
} from "@/lib/data/dashboard";
import { billsErrorMessage } from "@/hooks/use-bills-source";
import { budgetsErrorMessage } from "@/hooks/use-budgets-source";
import { expensesErrorMessage } from "@/hooks/use-expenses-source";
import { incomesErrorMessage } from "@/hooks/use-incomes-source";
import { mockBudgetSummaries } from "@/hooks/use-budgets-source";
import { monthKeyOf, totalIncomes, upcomingBills } from "@/lib/finance-calc";
import {
  mockBudgets,
  mockExpenses,
  mockIncomes,
  mockRecurringBills,
} from "@/lib/mock-data";
import { describeError, isSupabaseConfigured } from "@/lib/supabase/client";

export type DashboardMode = "real" | "mock";
export type DashboardStatus = "loading" | "error" | "ready";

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

function currentMonthStart(now: Date = new Date()): string {
  return `${monthKeyOf(now)}-01`;
}

const isSameMonth = (isoDate: string, monthStart: string) =>
  isoDate.slice(0, 7) === monthStart.slice(0, 7);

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
function mockDashboardData(monthStart: string): DashboardData {
  const monthIncomes = mockIncomes.filter((i) =>
    isSameMonth(i.incomeDate, monthStart)
  );
  const confirmedMonthExpenses = mockExpenses.filter(
    (e) => e.status === "confirmed" && isSameMonth(e.expenseDate, monthStart)
  );

  const monthlyIncome = totalIncomes(monthIncomes);
  const monthlyExpense = confirmedMonthExpenses.reduce(
    (sum, e) => sum + e.amount,
    0
  );

  const totals = new Map<string, number>();
  for (const expense of confirmedMonthExpenses) {
    totals.set(
      expense.category,
      (totals.get(expense.category) ?? 0) + expense.amount
    );
  }

  const newest = sortByNewest(mockExpenses);
  const now = new Date();

  return {
    monthStart,
    monthlyIncome,
    monthlyExpense,
    monthlyBalance: monthlyIncome - monthlyExpense,
    categoryExpense: [...totals.entries()]
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total),
    recentExpenses: newest.slice(0, 5),
    pendingExpenses: newest.filter((e) => e.status === "pending"),
    upcomingBills: upcomingBills(mockRecurringBills, now, 4),
    budgetSummary: mockBudgetSummaries(monthStart, mockBudgets),
    expenses: mockExpenses,
    incomes: mockIncomes,
    // Demo mode has no financial settings row → the card shows its
    // setup state (never fake numbers).
    financialSettings: null,
    safeToSpend: null,
  };
}

/** Dashboard metrics for the selected month + source state. */
export function useDashboardSource() {
  const initialMode: DashboardMode = isSupabaseConfigured ? "real" : "mock";
  const [mode, setMode] = useState<DashboardMode>(initialMode);
  const [monthStart, setMonthStart] = useState(() => currentMonthStart());
  const [data, setData] = useState<DashboardData | null>(() =>
    initialMode === "mock" ? mockDashboardData(currentMonthStart()) : null
  );
  const [status, setStatus] = useState<DashboardStatus>(
    initialMode === "mock" ? "ready" : "loading"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Every setState below happens after the await, never synchronously
  // inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (mode !== "real") return;
    let cancelled = false;
    getDashboardData(monthStart)
      .then((dashboard) => {
        if (cancelled) return;
        setData(dashboard);
        setStatus("ready");
        setLoadError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        setData(null);
        setStatus("error");
        setLoadError(dashboardErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, monthStart, reloadKey]);

  function retryLoad() {
    setStatus("loading");
    setLoadError(null);
    setReloadKey((key) => key + 1);
  }

  /**
   * Applies a local patch to the loaded data (used after a confirmed
   * write, e.g. reviewing a pending expense) without reloading every
   * table. No-ops while nothing is loaded.
   */
  function applyLocalUpdate(
    updater: (current: DashboardData) => DashboardData
  ) {
    setData((current) => (current ? updater(current) : current));
  }

  function switchMonth(next: string) {
    setMonthStart(next);
    if (mode === "mock") {
      setData(mockDashboardData(next));
      return;
    }
    setStatus("loading"); // monthStart is in the effect deps
  }

  function switchToMock() {
    setMode("mock");
    setData(mockDashboardData(monthStart));
    setStatus("ready");
    setLoadError(null);
  }

  function switchToReal() {
    setStatus("loading");
    setLoadError(null);
    setMode("real");
  }

  return {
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
  };
}
