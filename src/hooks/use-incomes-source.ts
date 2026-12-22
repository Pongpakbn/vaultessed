"use client";

// Shared data-source machine for income-backed screens (/incomes and
// the dashboard), mirroring use-expenses-source. The source is
// explicit and labelled — never silent:
//
//   • real — Supabase via @/lib/data/incomes (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "sample data" label

import { useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDemoLedger, subscribeDemoLedger, setDemoIncomes } from "@/lib/demo-ledger";

import { getIncomes, isIncomesError } from "@/lib/data/incomes";
import { financeKeys, sourceStatus, type SourceStatus } from "@/lib/finance-queries";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import type { Income } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type IncomesMode = "real" | "mock";
export type IncomesStatus = SourceStatus;

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_INCOME_MOCK =
  process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function incomesErrorMessage(error: unknown): string {
  if (isIncomesError(error)) {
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
 * Income list + its data-source state. Mutations should update the
 * list through `setIncomes` only AFTER the database confirms.
 */
export function useIncomesSource() {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  const { authConfigured } = useAuth();
  const [mode, setMode] = useState<IncomesMode>(authConfigured ? "real" : "mock");
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: financeKeys.incomes, queryFn: () => getIncomes(), enabled: mode === "real" });

  function setRealIncomes(update: (rows: Income[]) => Income[]) {
    queryClient.setQueryData<Income[]>(financeKeys.incomes, rows => update(rows ?? []));
  }

  return {
    mode,
    status: mode === "mock" ? ("ready" as const) : sourceStatus(query),
    incomes: mode === "mock" ? demo.incomes : query.data ?? NO_INCOMES,
    setIncomes: mode === "mock" ? setDemoIncomes : setRealIncomes,
    loadError: query.error ? incomesErrorMessage(query.error) : null,
    // A refresh already on its way (a save starts one) is joined, not repeated.
    retryLoad: () => { if (mode === "real") void query.refetch({ cancelRefetch: false }); },
    switchToMock: () => setMode("mock"),
    switchToReal: () => setMode("real"),
  };
}

/** One shared empty list, so "nothing loaded yet" does not look like a change on every render. */
const NO_INCOMES: Income[] = [];
