"use client";

// Shared data-source machine for expense-backed screens (/expenses and
// the dashboard). The source is explicit and labelled — never silent:
//
//   • real — Supabase via @/lib/data/expenses (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "ตัวอย่างข้อมูล" label
//
// Real mode never fakes a user: without a signed-in session it ends in
// the error state with a readable Thai message (and a dev-only switch
// to the demo dataset).

import { useEffect, useState, useSyncExternalStore } from "react";
import { getDemoLedger, subscribeDemoLedger, setDemoExpenses } from "@/lib/demo-ledger";
import { useEntryWrites } from "@/components/providers/entry-drafts-provider";

import { getExpenses, isExpensesError } from "@/lib/data/expenses";
import type { ExpenseScope } from "@/lib/finance-calc";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import type { Expense } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type ExpensesMode = "real" | "mock";
export type ExpensesStatus = "loading" | "error" | "ready";

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_MOCK = process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function expensesErrorMessage(error: unknown): string {
  if (isExpensesError(error)) {
    switch (error.kind) {
      case "not_configured":
        return "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local";
      case "not_authenticated":
        return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้งเพื่อดูรายจ่าย";
      case "not_found":
        return "ไม่พบรายการ หรือรายการนี้ไม่ได้เป็นของผู้ใช้ปัจจุบัน";
      case "invalid_input":
        return `ข้อมูลไม่ถูกต้อง: ${error.message}`;
      case "database":
        return SERVER_ERROR_MESSAGE; // raw driver messages stay out of the UI
    }
  }
  return describeError(error);
}

/**
 * Expense list for `scope` + its data-source state. Mutations should
 * update the list through `setExpenses` only AFTER the database
 * confirms. Mock mode holds the whole demo set; callers filter it with
 * expenseInScope.
 */
export function useExpensesSource(scope: ExpenseScope) {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  // Real mode whenever credentials exist; mock only as the labelled
  // demo (no credentials) or via the dev-only fallback switch.
  const { authConfigured } = useAuth();
  const initialMode: ExpensesMode = authConfigured ? "real" : "mock";
  const [mode, setMode] = useState<ExpensesMode>(initialMode);
  const { store: writeStore, revision: writeRevision } = useEntryWrites(mode === "mock");
  const [loadedWriteRevision, setLoadedWriteRevision] = useState(-1);
  const [expenses, setExpenses] = useState<Expense[]>(
    initialMode === "mock" ? getDemoLedger().expenses : []
  );
  const [status, setStatus] = useState<ExpensesStatus>(
    initialMode === "mock" ? "ready" : "loading"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedScope, setLoadedScope] = useState<ExpenseScope | null>(null);

  // Every setState below happens after the await, never synchronously
  // inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (mode !== "real") return;
    let cancelled = false;
    getExpenses(scope)
      .then((rows) => {
        if (cancelled || writeRevision !== writeStore.getSnapshot().revision) return;
        setExpenses(rows);
        setLoadedWriteRevision(writeRevision);
        setLoadedScope(scope);
        setStatus("ready");
        setLoadError(null);
      })
      .catch((error) => {
        if (cancelled || writeRevision !== writeStore.getSnapshot().revision) return;
        setExpenses([]);
        setLoadedWriteRevision(writeRevision);
        setLoadedScope(scope);
        setStatus("error");
        setLoadError(expensesErrorMessage(error));
      });
    return () => {
      cancelled = true; // a mode switch must not be overwritten late
    };
  }, [mode, reloadKey, scope, writeStore, writeRevision]);

  function retryLoad() {
    if (mode !== "real") {
      setExpenses(getDemoLedger().expenses);
      setStatus("ready");
      setLoadError(null);
      return;
    }
    setStatus("loading");
    setLoadError(null);
    setReloadKey((key) => key + 1);
  }

  function switchToMock() {
    setMode("mock");
    setExpenses(getDemoLedger().expenses);
    setStatus("ready");
    setLoadError(null);
  }

  function switchToReal() {
    setStatus("loading");
    setLoadError(null);
    setMode("real"); // triggers the load effect
  }

  return {
    mode,
    // Rows of the previous scope stay in state until the new ones land.
    status:
      mode === "real" && status !== "loading" && (loadedScope !== scope || loadedWriteRevision !== writeRevision)
        ? ("loading" as const)
        : status,
    expenses: mode === "mock" ? demo.expenses : expenses,
    setExpenses: mode === "mock" ? setDemoExpenses : setExpenses,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  };
}
