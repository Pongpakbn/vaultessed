"use client";

// Dashboard source hook: holds the selected month and loads ALL
// dashboard metrics through @/lib/data/dashboard (one fetch per table,
// authenticated + RLS-scoped). Mirrors the other source hooks:
//
//   • real — Supabase via getDashboardData
//   • mock — the demo dataset with identical rules, always labelled
//
// The month selector lives here: switching months reloads the metrics.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useEntryWrites } from "@/components/providers/entry-drafts-provider";
import { createExpense } from "@/lib/data/expenses";
import { createIncome } from "@/lib/data/incomes";
import { demoAnalysisFor, getDemoAccounts, getDemoTransfers } from "@/lib/demo-accounts";
import { getDemoLedger, subscribeDemoLedger, setDemoExpenses, setDemoIncomes } from "@/lib/demo-ledger";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Expense, FinancialSettings, Income, ExpenseInput, IncomeInput } from "@/types/finance";
import { accountsTotal } from "@/lib/account-activity";
import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";

import {
  getDashboardData,
  type DashboardData,
} from "@/lib/data/dashboard";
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

/** Dashboard metrics for the selected month + source state. */
export function useDashboardSource() {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  const { authConfigured } = useAuth();
  const initialMode: DashboardMode = authConfigured ? "real" : "mock";
  const [mode, setMode] = useState<DashboardMode>(initialMode);
  const writes = useEntryWrites(mode === "mock");
  const writeStore = writes.store;
  const writeRevision = writes.revision;
  const [monthStart, setMonthStart] = useState(() => currentMonthStart(new Date(), initialMode === "mock" ? DEMO_INCOME_DAY : null));
  // Once the user picks a month, a later load must not move them back to the current cycle.
  const monthPicked = useRef(false);
  const [data, setData] = useState<DashboardData | null>(() =>
    initialMode === "mock" ? mockDashboardData(monthStart) : null
  );
  const [status, setStatus] = useState<DashboardStatus>(
    initialMode === "mock" ? "ready" : "loading"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [loadedWriteRevision, setLoadedWriteRevision] = useState(-1);

  // Every setState below happens after the await, never synchronously
  // inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (mode !== "real") return;
    let cancelled = false;
    const revision = writeRevision;
    getDashboardData(monthStart)
      .then((dashboard) => {
        if (cancelled || revision !== writeStore.getSnapshot().revision) return;
        // The income day is only known once Settings are read: if today already belongs to the next cycle, open that one.
        const currentMonth = currentMonthStart(new Date(), dashboard.financialSettings?.incomeDay ?? null);
        if (!monthPicked.current && currentMonth !== monthStart) { setMonthStart(currentMonth); return; }
        setData(dashboard);
        setLastLoadedAt(new Date());
        setStatus("ready");
        setLoadError(null);
        setLoadedWriteRevision(revision);
      })
      .catch((error) => {
        if (cancelled || revision !== writeStore.getSnapshot().revision) return;
        setData(null);
        setStatus("error");
        setLoadError(dashboardErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, monthStart, reloadKey, writeStore, writeRevision]);

  function retryLoad() {
    if (mode !== "real") {
      setData(mockDashboardData(monthStart));
      setStatus("ready");
      setLoadError(null);
      return;
    }
    setStatus("loading");
    setLoadError(null);
    setReloadKey((key) => key + 1);
  }

  function switchMonth(next: string) {
    monthPicked.current = true;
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

  async function recordExpense(input: ExpenseInput) {
    if (mode === "mock") {
      { const { accountId, ...rest } = input; const analysis = demoAnalysisFor(accountId); setDemoExpenses(rows => [{ ...rest, ...(analysis ? { analysis } : {}), id: crypto.randomUUID(), userId: MOCK_USER_ID, createdAt: new Date().toISOString() }, ...rows]); }
    } else {
      try { await createExpense(input); } catch (error) { throw new Error(expensesErrorMessage(error)); }
      setStatus("loading");
      setReloadKey((key) => key + 1);
    }
  }
  async function recordIncome(input: IncomeInput) {
    if (mode === "mock") {
      { const { accountId, ...rest } = input; const analysis = demoAnalysisFor(accountId); setDemoIncomes(rows => [{ ...rest, ...(analysis ? { analysis } : {}), source: "web", id: crypto.randomUUID(), userId: MOCK_USER_ID, createdAt: new Date().toISOString() }, ...rows]); }
    } else {
      try { await createIncome(input); } catch (error) { throw new Error(incomesErrorMessage(error)); }
      setStatus("loading");
      setReloadKey((key) => key + 1);
    }
  }
  return {
    mode,
    status: mode === "real" && status === "ready" && loadedWriteRevision < writeRevision ? ("loading" as const) : status,
    monthStart,
    switchMonth,
    data: mode === "mock" ? mockDashboardData(monthStart, demo.expenses, demo.incomes) : data,
    recordExpense,
    recordIncome,
    lastLoadedAt,
    lastSavedRecord: mode === "real" && loadedWriteRevision < writeRevision ? writes.lastSaved : null,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  };
}
