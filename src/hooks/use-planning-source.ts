"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useEntryWrites } from "@/components/providers/entry-drafts-provider";
import { getRecurringBills } from "@/lib/data/recurring-bills";
import { getInstallments } from "@/lib/data/installments";
import { getFinancialSettings } from "@/lib/data/financial-settings";
import { computeBudgetSummaries, getBudgetsWithSummaries } from "@/lib/data/budgets";
import { getDemoLedger, subscribeDemoLedger } from "@/lib/demo-ledger";
import { mockRecurringBills } from "@/lib/mock-data";
import { toBangkokISODate } from "@/lib/finance-calc";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { InstallmentState } from "@/lib/installments";

export type PlanningSection<T> = { status: "loading" | "error" | "ready"; data: T | null; retry: () => void };

function useSection<T>(loader: () => Promise<T>, demoData: T, demo: boolean, revision = 0): PlanningSection<T> {
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<{ request: number; revision: number; loader: () => Promise<T>; data: T | null; status: "error" | "ready" } | null>(null);
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    loader().then(data => { if (!cancelled) setResult({ request, revision, loader, data, status: "ready" }); })
      .catch(() => { if (!cancelled) setResult({ request, revision, loader, data: null, status: "error" }); });
    return () => { cancelled = true; };
  }, [demo, loader, request, revision]);
  const current = result?.request === request && result?.loader === loader && result?.revision === revision;
  return { status: demo ? "ready" : current ? result.status : "loading",
    data: demo ? demoData : current ? result.data : null,
    retry: () => setRequest(value => value + 1) };
}

const emptyInstallments: InstallmentState = { plans: [], payments: [] };

export function usePlanningSource() {
  const demo = !isSupabaseConfigured;
  const writes = useEntryWrites(demo);
  const [now, setNow] = useState(() => new Date());
  const month = `${toBangkokISODate(now).slice(0, 7)}-01`;
  const ledger = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  const loadBudgets = useCallback(() => getBudgetsWithSummaries(month), [month]);
  const budgets = ledger.budgets.filter(row => row.monthStart === month);
  const bills = useSection(getRecurringBills, mockRecurringBills, demo);
  const installments = useSection(getInstallments, emptyInstallments, demo);
  const budget = useSection(loadBudgets, { budgets, summaries: computeBudgetSummaries(budgets, ledger.expenses, month, ledger.incomes) }, demo, writes.revision);
  const settings = useSection(getFinancialSettings, null, demo);
  return { demo, now, bills, installments, budget, settings, refresh: () => {
    setNow(new Date()); bills.retry(); installments.retry(); budget.retry(); settings.retry();
  } };
}
