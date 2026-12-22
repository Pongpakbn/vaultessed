"use client";

// Shared data-source machine for expense-backed screens (/expenses and
// the dashboard). The source is explicit and labelled — never silent:
//
//   • real — Supabase via @/lib/data/expenses (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "sample data" label
//
// Real mode never fakes a user: without a signed-in session it ends in
// the error state with a readable Thai message (and a dev-only switch
// to the demo dataset).

import { useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDemoLedger, subscribeDemoLedger, setDemoExpenses } from "@/lib/demo-ledger";

import { getExpenses, getExpensesBetween, isExpensesError } from "@/lib/data/expenses";
import { financeKeys, sourceStatus, type SourceStatus } from "@/lib/finance-queries";
import type { ExpenseScope } from "@/lib/finance-calc";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import type { Expense } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type ExpensesMode = "real" | "mock";
export type ExpensesStatus = SourceStatus;

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_MOCK = process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function expensesErrorMessage(error: unknown): string {
  if (isExpensesError(error)) {
    switch (error.kind) {
      case "not_configured":
        return "Supabase is not set up. Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local";
      case "not_authenticated":
        return "Your session has expired. Please sign in again to see your expenses";
      case "not_found":
        return "The entry was not found, or it does not belong to the current user";
      case "invalid_input":
        return `The data is not valid: ${error.message}`;
      case "database":
        return SERVER_ERROR_MESSAGE; // raw driver messages stay out of the UI
    }
  }
  return describeError(error);
}

/**
 * Rows for `scope`. A month also brings the month before it: the payday cycle named after a month starts there, and the
 * payday is not known yet when the page opens. Asking for both at once saves a second load (and a second skeleton).
 */
function loadExpenses(scope: ExpenseScope): Promise<Expense[]> {
  if (scope === "all" || scope === "pending") return getExpenses(scope);
  const [year, month] = scope.split("-").map(Number);
  const isoDate = (date: Date) => date.toISOString().slice(0, 10);
  return getExpensesBetween(isoDate(new Date(Date.UTC(year, month - 2, 1))), isoDate(new Date(Date.UTC(year, month, 0))));
}

/**
 * Expense list for `scope` + its data-source state. Mutations should
 * update the list through `setExpenses` only AFTER the database
 * confirms. The list can hold more than `scope` (mock mode holds the
 * whole demo set, a month includes the one before); callers filter it.
 */
export function useExpensesSource(scope: ExpenseScope) {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  // Real mode whenever credentials exist; mock only as the labelled
  // demo (no credentials) or via the dev-only fallback switch.
  const { authConfigured } = useAuth();
  const [mode, setMode] = useState<ExpensesMode>(authConfigured ? "real" : "mock");
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: financeKeys.expenses(scope), queryFn: () => loadExpenses(scope), enabled: mode === "real" });

  function setRealExpenses(update: (rows: Expense[]) => Expense[]) {
    queryClient.setQueryData<Expense[]>(financeKeys.expenses(scope), rows => update(rows ?? []));
  }

  return {
    mode,
    status: mode === "mock" ? ("ready" as const) : sourceStatus(query),
    expenses: mode === "mock" ? demo.expenses : query.data ?? NO_EXPENSES,
    setExpenses: mode === "mock" ? setDemoExpenses : setRealExpenses,
    loadError: query.error ? expensesErrorMessage(query.error) : null,
    // A refresh already on its way (a save starts one) is joined, not repeated.
    retryLoad: () => { if (mode === "real") void query.refetch({ cancelRefetch: false }); },
    switchToMock: () => setMode("mock"),
    switchToReal: () => setMode("real"),
  };
}

/** One shared empty list, so "nothing loaded yet" does not look like a change on every render. */
const NO_EXPENSES: Expense[] = [];
