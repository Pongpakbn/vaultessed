"use client";

// Shared data-source machine for recurring-bill screens (/bills and
// the dashboard), mirroring use-expenses-source / use-incomes-source.
// The source is explicit and labelled — never silent:
//
//   • real — Supabase via @/lib/data/recurring-bills (needs env vars
//     + a signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "ตัวอย่างข้อมูล" label

import { useEffect, useState } from "react";

import {
  getRecurringBills,
  isRecurringBillsError,
} from "@/lib/data/recurring-bills";
import { mockRecurringBills } from "@/lib/mock-data";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import type { RecurringBill } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type BillsMode = "real" | "mock";
export type BillsStatus = "loading" | "error" | "ready";

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_BILL_MOCK =
  process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function billsErrorMessage(error: unknown): string {
  if (isRecurringBillsError(error)) {
    switch (error.kind) {
      case "not_configured":
        return "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local";
      case "not_authenticated":
        return "การใช้ข้อมูลจริงต้องเข้าสู่ระบบก่อน (ฐานข้อมูลอนุญาตเฉพาะผู้ใช้ที่ยืนยันตัวตนแล้ว)";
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
 * Recurring-bill list + its data-source state. Mutations should update
 * the list through `setBills` only AFTER the database confirms.
 */
export function useBillsSource() {
  const { authConfigured } = useAuth();
  const initialMode: BillsMode = authConfigured ? "real" : "mock";
  const [mode, setMode] = useState<BillsMode>(initialMode);
  const [bills, setBills] = useState<RecurringBill[]>(
    initialMode === "mock" ? mockRecurringBills : []
  );
  const [status, setStatus] = useState<BillsStatus>(
    initialMode === "mock" ? "ready" : "loading"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Every setState below happens after the await, never synchronously
  // inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (mode !== "real") return;
    let cancelled = false;
    getRecurringBills()
      .then((rows) => {
        if (cancelled) return;
        setBills(rows);
        setStatus("ready");
        setLoadError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        setBills([]);
        setStatus("error");
        setLoadError(billsErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, reloadKey]);

  function retryLoad() {
    if (mode !== "real") {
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
    setBills(mockRecurringBills);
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
    bills,
    setBills,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  };
}
