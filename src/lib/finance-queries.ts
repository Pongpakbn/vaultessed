// The browser's cache of the signed-in user's finance data (TanStack Query): what is cached under which key, and when it
// is thrown away. Pages show the cached rows at once when they are opened again and refresh them quietly.
import type { QueryClient } from "@tanstack/react-query";

import type { ExpenseScope } from "@/lib/finance-calc";

export const financeKeys = {
  all: ["finance"] as const,
  accounts: (demo: boolean) => ["finance", "accounts", demo ? "demo" : "live"] as const,
  accountTotal: (demo: boolean, revision: number) => ["finance", "account-total", demo ? "demo" : "live", revision] as const,
  bills: ["finance", "bills"] as const,
  budgets: (monthStart: string, incomeDay: number | null) => ["finance", "budgets", monthStart, incomeDay] as const,
  dashboard: (monthStart: string) => ["finance", "dashboard", monthStart] as const,
  expenses: (scope: ExpenseScope) => ["finance", "expenses", scope] as const,
  incomes: ["finance", "incomes"] as const,
  installments: ["finance", "installments"] as const,
  settings: ["finance", "settings"] as const,
};

/**
 * Call after anything was saved. One entry changes totals on several pages, so every cached answer is out of date:
 * pages that are not open forget theirs (they load fresh next time), the open one keeps its rows and refreshes.
 */
export function refreshFinanceData(client: QueryClient) {
  client.removeQueries({ queryKey: financeKeys.all, type: "inactive" });
  void client.invalidateQueries({ queryKey: financeKeys.all });
}

export type SourceStatus = "loading" | "error" | "ready";

type QueryState = { isError: boolean; isFetching: boolean; isPending: boolean; isPlaceholderData: boolean };

/** "loading" only while there is nothing right to show; a quiet refresh of rows already on screen stays "ready". */
export function sourceStatus({ isError, isFetching, isPending, isPlaceholderData }: QueryState): SourceStatus {
  if (isError) return isFetching ? "loading" : "error";
  // Placeholder data is the previous month's: right for the page's frame, wrong as this month's figures.
  return isPending || isPlaceholderData ? "loading" : "ready";
}
