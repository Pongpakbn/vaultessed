"use client";

// Shared data-source machine for recurring-bill screens (/bills and
// the dashboard), mirroring use-expenses-source / use-incomes-source.
// The source is explicit and labelled — never silent:
//
//   • real — Supabase via @/lib/data/recurring-bills (needs env vars
//     + a signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "sample data" label

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getRecurringBills,
  isRecurringBillsError,
} from "@/lib/data/recurring-bills";
import { financeKeys, sourceStatus, type SourceStatus } from "@/lib/finance-queries";
import { mockRecurringBills } from "@/lib/mock-data";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import type { RecurringBill } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type BillsMode = "real" | "mock";
export type BillsStatus = SourceStatus;

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_BILL_MOCK =
  process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function billsErrorMessage(error: unknown): string {
  if (isRecurringBillsError(error)) {
    switch (error.kind) {
      case "not_configured":
        return "Supabase is not set up. Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local";
      case "not_authenticated":
        return "Please sign in to use real data (the database only allows verified users)";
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
 * Recurring-bill list + its data-source state. Mutations should update
 * the list through `setBills` only AFTER the database confirms.
 */
export function useBillsSource() {
  const { authConfigured } = useAuth();
  const [mode, setMode] = useState<BillsMode>(authConfigured ? "real" : "mock");
  const [demoBills, setDemoBills] = useState<RecurringBill[]>(mockRecurringBills);
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: financeKeys.bills, queryFn: getRecurringBills, enabled: mode === "real" });

  function setRealBills(update: (rows: RecurringBill[]) => RecurringBill[]) {
    queryClient.setQueryData<RecurringBill[]>(financeKeys.bills, rows => update(rows ?? []));
  }

  return {
    mode,
    status: mode === "mock" ? ("ready" as const) : sourceStatus(query),
    bills: mode === "mock" ? demoBills : query.data ?? NO_BILLS,
    setBills: mode === "mock" ? setDemoBills : setRealBills,
    loadError: query.error ? billsErrorMessage(query.error) : null,
    // A refresh already on its way (a save starts one) is joined, not repeated.
    retryLoad: () => { if (mode === "real") void query.refetch({ cancelRefetch: false }); },
    switchToMock: () => setMode("mock"),
    switchToReal: () => setMode("real"),
  };
}

/** One shared empty list, so "nothing loaded yet" does not look like a change on every render. */
const NO_BILLS: RecurringBill[] = [];
