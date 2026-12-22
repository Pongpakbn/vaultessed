"use client";

// Shared data-source machine for the budgets screen, mirroring the
// other source hooks plus a month selector. The source is explicit
// and labelled — never silent:
//
//   • real — Supabase via @/lib/data/budgets (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "sample data" label

import { useState, useSyncExternalStore } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getDemoLedger, setDemoMonthBudgets, subscribeDemoLedger } from "@/lib/demo-ledger";
import { demoBudgetSummaries } from "@/lib/demo-finance";
import { useIncomeDay } from "@/hooks/use-income-day";
import { financeKeys, sourceStatus, type SourceStatus } from "@/lib/finance-queries";
import { currentCycleMonthStart, getPaydayCycleRange } from "@/lib/payday-cycle";

import {
  getBudgetsWithSummaries,
  isBudgetsError,
} from "@/lib/data/budgets";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import { monthKeyOf, toBangkokISODate } from "@/lib/finance-calc";
import type { Budget, BudgetSummary } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type BudgetsMode = "real" | "mock";
export type BudgetsStatus = SourceStatus;

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_BUDGET_MOCK =
  process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function budgetsErrorMessage(error: unknown): string {
  if (isBudgetsError(error)) {
    switch (error.kind) {
      case "not_configured":
        return "Supabase is not set up. Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local";
      case "not_authenticated":
        return "Please sign in to use real data (the database only allows verified users)";
      case "not_found":
        return "The entry was not found, or it does not belong to the current user";
      case "invalid_input":
        return `The data is not valid: ${error.message}`;
      case "duplicate":
        return error.message; // already a friendly Thai message
      case "database":
        return SERVER_ERROR_MESSAGE; // raw driver messages stay out of the UI
    }
  }
  return describeError(error);
}

/** Current month as "YYYY-MM-01". */
export function currentMonthStart(now: Date = new Date(), incomeDay: number | null = null): string {
  return incomeDay ? currentCycleMonthStart(toBangkokISODate(now), incomeDay) : `${monthKeyOf(now)}-01`;
}

/** Mock-mode summaries — the same computation as the real data layer,
 *  over the demo dataset, so demo cards can never drift from real
 *  ones. */
export const mockBudgetSummaries = demoBudgetSummaries;

/**
 * Budgets for the selected month + their summaries, with the
 * data-source state machine. Mutations should be followed by
 * `reload()` — the list only changes AFTER the database confirms.
 */
export function useBudgetsSource() {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  const { authConfigured } = useAuth();
  const [mode, setMode] = useState<BudgetsMode>(authConfigured ? "real" : "mock");
  // Budgets are counted over the payday cycle, so the first load waits for the payday.
  const { incomeDay, ready: incomeDayReady } = useIncomeDay(mode === "mock");
  // Until the user picks a month, the page follows the current cycle.
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const monthStart = pickedMonth ?? currentMonthStart(new Date(), incomeDay);
  const query = useQuery({
    queryKey: financeKeys.budgets(monthStart, incomeDay),
    queryFn: () => getBudgetsWithSummaries(monthStart, incomeDay),
    enabled: mode === "real" && incomeDayReady,
    placeholderData: keepPreviousData,
  });

  // A refresh already on its way (a save starts one) is joined, not repeated.
  const reload = () => { if (mode === "real") void query.refetch({ cancelRefetch: false }); };

  return {
    mode,
    status: mode === "mock" ? ("ready" as const) : sourceStatus(query),
    monthStart,
    switchMonth: setPickedMonth,
    budgets: mode === "mock" ? demo.budgets.filter(row => row.monthStart === monthStart) : query.data?.budgets ?? NO_BUDGETS,
    /** Sample mode only: real budgets change through the API and `reload`. */
    setDemoBudgets: (update: Budget[] | ((rows: Budget[]) => Budget[])) => setDemoMonthBudgets(monthStart, update),
    summaries: mode === "mock" ? demoBudgetSummaries(monthStart) : query.data?.summaries ?? NO_SUMMARIES,
    /** The dates the summaries count (the payday cycle, or the calendar month). */
    cycle: getPaydayCycleRange(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), incomeDay),
    loadError: query.error ? budgetsErrorMessage(query.error) : null,
    reload,
    retryLoad: reload,
    switchToMock: () => setMode("mock"),
    switchToReal: () => setMode("real"),
  };
}

/** Shared empty lists, so "nothing loaded yet" does not look like a change on every render. */
const NO_BUDGETS: Budget[] = [];
const NO_SUMMARIES: BudgetSummary[] = [];
