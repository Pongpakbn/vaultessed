"use client";

// Shared data-source machine for the budgets screen, mirroring the
// other source hooks plus a month selector. The source is explicit
// and labelled — never silent:
//
//   • real — Supabase via @/lib/data/budgets (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "ตัวอย่างข้อมูล" label

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getDemoLedger, setDemoMonthBudgets, subscribeDemoLedger } from "@/lib/demo-ledger";
import { DEMO_INCOME_DAY, demoBudgetSummaries } from "@/lib/demo-finance";
import { getFinancialSettings } from "@/lib/data/financial-settings";
import { currentCycleMonthStart, getPaydayCycleRange } from "@/lib/payday-cycle";
import { useEntryWrites } from "@/components/providers/entry-drafts-provider";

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
export type BudgetsStatus = "loading" | "error" | "ready";

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_BUDGET_MOCK =
  process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function budgetsErrorMessage(error: unknown): string {
  if (isBudgetsError(error)) {
    switch (error.kind) {
      case "not_configured":
        return "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local";
      case "not_authenticated":
        return "การใช้ข้อมูลจริงต้องเข้าสู่ระบบก่อน (ฐานข้อมูลอนุญาตเฉพาะผู้ใช้ที่ยืนยันตัวตนแล้ว)";
      case "not_found":
        return "ไม่พบรายการ หรือรายการนี้ไม่ได้เป็นของผู้ใช้ปัจจุบัน";
      case "invalid_input":
        return `ข้อมูลไม่ถูกต้อง: ${error.message}`;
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
  const initialMode: BudgetsMode = authConfigured ? "real" : "mock";
  const [mode, setMode] = useState<BudgetsMode>(initialMode);
  const { store: writeStore, revision: writeRevision } = useEntryWrites(mode === "mock");
  const [loaded, setLoaded] = useState<{ month: string; revision: number } | null>(null);
  const [monthStart, setMonthStart] = useState(() => currentMonthStart(new Date(), initialMode === "mock" ? DEMO_INCOME_DAY : null));
  // Payday from Settings (null until read, or when not set): budgets are counted over the payday cycle.
  const [incomeDay, setIncomeDay] = useState<number | null>(initialMode === "mock" ? DEMO_INCOME_DAY : null);
  // Once the user picks a month, a later load must not move them back to the current cycle.
  const monthPicked = useRef(false);
  const [budgets, setBudgets] = useState<Budget[]>(() =>
    initialMode === "mock"
      ? demo.budgets.filter((b) => b.monthStart === monthStart)
      : []
  );
  const [summaries, setSummaries] = useState<BudgetSummary[]>(() =>
    initialMode === "mock" ? mockBudgetSummaries(monthStart) : []
  );
  const [status, setStatus] = useState<BudgetsStatus>(
    initialMode === "mock" ? "ready" : "loading"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Every setState below happens after the await, never synchronously
  // inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (mode !== "real") return;
    let cancelled = false;
    // Settings are optional here: without them (not set up, or unreadable) the calendar month is used.
    getFinancialSettings()
      .then(settings => settings?.incomeDay ?? null, () => null)
      .then(async day => {
        const currentMonth = currentMonthStart(new Date(), day);
        if (!monthPicked.current && currentMonth !== monthStart) return { kind: "move" as const, month: currentMonth, day };
        return { kind: "loaded" as const, ...(await getBudgetsWithSummaries(monthStart, day)), day };
      })
      .then(result => {
        if (cancelled || writeRevision !== writeStore.getSnapshot().revision) return;
        setIncomeDay(result.day);
        if (result.kind === "move") { setMonthStart(result.month); return; }
        const { budgets: rows, summaries: sums } = result;
        setBudgets(rows);
        setSummaries(sums);
        setLoaded({ month: monthStart, revision: writeRevision });
        setStatus("ready");
        setLoadError(null);
      })
      .catch((error) => {
        if (cancelled || writeRevision !== writeStore.getSnapshot().revision) return;
        setBudgets([]);
        setSummaries([]);
        setLoaded({ month: monthStart, revision: writeRevision });
        setStatus("error");
        setLoadError(budgetsErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, monthStart, reloadKey, writeStore, writeRevision]);

  const reload = useCallback(() => {
    if (mode !== "real") {
      setStatus("ready");
      setLoadError(null);
      return;
    }
    setStatus("loading");
    setLoadError(null);
    setReloadKey((key) => key + 1);
  }, [mode]);

  function retryLoad() {
    reload();
  }

  function switchMonth(next: string) {
    monthPicked.current = true;
    setMonthStart(next);
    if (mode === "mock") {
      return;
    }
    setStatus("loading");
    // monthStart is in the effect deps — the fetch follows.
  }

  function switchToMock() {
    setMode("mock");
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
    status: mode === "real" && status !== "loading" && (loaded?.month !== monthStart || loaded?.revision !== writeRevision) ? ("loading" as const) : status,
    monthStart,
    switchMonth,
    budgets: mode === "mock" ? demo.budgets.filter(row => row.monthStart === monthStart) : budgets,
    setBudgets: mode === "mock" ? (update: Budget[] | ((rows: Budget[]) => Budget[])) => setDemoMonthBudgets(monthStart, update) : setBudgets,
    summaries: mode === "mock" ? demoBudgetSummaries(monthStart) : summaries,
    /** The dates the summaries count (the payday cycle, or the calendar month). */
    cycle: getPaydayCycleRange(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), incomeDay),
    loadError,
    reload,
    retryLoad,
    switchToMock,
    switchToReal,
  };
}
