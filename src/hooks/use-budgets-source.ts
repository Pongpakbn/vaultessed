"use client";

// Shared data-source machine for the budgets screen, mirroring the
// other source hooks plus a month selector. The source is explicit
// and labelled — never silent:
//
//   • real — Supabase via @/lib/data/budgets (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "ตัวอย่างข้อมูล" label

import { useCallback, useEffect, useState } from "react";

import {
  getBudgetsWithSummaries,
  isBudgetsError,
} from "@/lib/data/budgets";
import { mockBudgets, mockExpenses } from "@/lib/mock-data";
import { describeError, isSupabaseConfigured } from "@/lib/supabase/client";
import { monthKeyOf } from "@/lib/finance-calc";
import type { Budget, BudgetSummary } from "@/types/finance";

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
        return "เชื่อมต่อฐานข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง"; // raw driver messages stay out of the UI
    }
  }
  return describeError(error);
}

/** Current month as "YYYY-MM-01". */
export function currentMonthStart(now: Date = new Date()): string {
  return `${monthKeyOf(now)}-01`;
}

/** Mock-mode summaries — same rules as the real data layer. */
export function mockBudgetSummaries(
  monthStart: string,
  budgets: Budget[] = mockBudgets
): BudgetSummary[] {
  const monthKey = monthStart.slice(0, 7);
  const spent = new Map<string, number>();
  for (const expense of mockExpenses) {
    if (
      expense.status === "confirmed" &&
      expense.expenseDate.slice(0, 7) === monthKey
    ) {
      spent.set(
        expense.category,
        (spent.get(expense.category) ?? 0) + expense.amount
      );
    }
  }
  return budgets
    .filter((budget) => budget.monthStart.slice(0, 7) === monthKey)
    .map((budget) => {
      const spentAmount = spent.get(budget.category) ?? 0;
      const percentageUsed =
        budget.amount > 0 ? (spentAmount / budget.amount) * 100 : 0;
      return {
        category: budget.category,
        budgetAmount: budget.amount,
        spentAmount,
        remainingAmount: budget.amount - spentAmount,
        percentageUsed,
        status:
          percentageUsed > 100
            ? "over"
            : percentageUsed >= 70
              ? "warning"
              : "safe",
      };
    });
}

/**
 * Budgets for the selected month + their summaries, with the
 * data-source state machine. Mutations should be followed by
 * `reload()` — the list only changes AFTER the database confirms.
 */
export function useBudgetsSource() {
  const initialMode: BudgetsMode = isSupabaseConfigured ? "real" : "mock";
  const [mode, setMode] = useState<BudgetsMode>(initialMode);
  const [monthStart, setMonthStart] = useState(() => currentMonthStart());
  const [budgets, setBudgets] = useState<Budget[]>(() =>
    initialMode === "mock"
      ? mockBudgets.filter((b) => b.monthStart.slice(0, 7) === monthStart.slice(0, 7))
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
    getBudgetsWithSummaries(monthStart)
      .then(({ budgets: rows, summaries: sums }) => {
        if (cancelled) return;
        setBudgets(rows);
        setSummaries(sums);
        setStatus("ready");
        setLoadError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        setBudgets([]);
        setSummaries([]);
        setStatus("error");
        setLoadError(budgetsErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, monthStart, reloadKey]);

  const reload = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  function retryLoad() {
    setStatus("loading");
    setLoadError(null);
    reload();
  }

  function switchMonth(next: string) {
    setMonthStart(next);
    if (mode === "mock") {
      setBudgets(
        mockBudgets.filter((b) => b.monthStart.slice(0, 7) === next.slice(0, 7))
      );
      setSummaries(mockBudgetSummaries(next));
      return;
    }
    setStatus("loading");
    // monthStart is in the effect deps — the fetch follows.
  }

  function switchToMock() {
    setMode("mock");
    setBudgets(
      mockBudgets.filter((b) => b.monthStart.slice(0, 7) === monthStart.slice(0, 7))
    );
    setSummaries(mockBudgetSummaries(monthStart));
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
    budgets,
    setBudgets,
    summaries,
    setSummaries,
    loadError,
    reload,
    retryLoad,
    switchToMock,
    switchToReal,
  };
}
