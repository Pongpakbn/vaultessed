"use client";

// Shared data-source machine for income-backed screens (/incomes and
// the dashboard), mirroring use-expenses-source. The source is
// explicit and labelled — never silent:
//
//   • real — Supabase via @/lib/data/incomes (needs env vars + a
//     signed-in user; RLS scopes rows to the owner)
//   • mock — the demo dataset, always shown with a "ตัวอย่างข้อมูล" label

import { useEffect, useState, useSyncExternalStore } from "react";
import { useEntryWrites } from "@/components/providers/entry-drafts-provider";
import { getDemoLedger, subscribeDemoLedger, setDemoIncomes } from "@/lib/demo-ledger";

import { getIncomes, isIncomesError } from "@/lib/data/incomes";
import { useAuth } from "@/components/providers/auth-provider";
import { describeError } from "@/lib/supabase/client";
import type { Income } from "@/types/finance";
import { SERVER_ERROR_MESSAGE } from "@/domain/errors";

export type IncomesMode = "real" | "mock";
export type IncomesStatus = "loading" | "error" | "ready";

/** Demo fallback is a development aid only — never offered in production. */
export const CAN_FALLBACK_TO_INCOME_MOCK =
  process.env.NODE_ENV === "development";

/** Maps data-layer errors to readable Thai messages (never hidden). */
export function incomesErrorMessage(error: unknown): string {
  if (isIncomesError(error)) {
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
 * Income list + its data-source state. Mutations should update the
 * list through `setIncomes` only AFTER the database confirms.
 */
export function useIncomesSource() {
  const demo = useSyncExternalStore(subscribeDemoLedger, getDemoLedger, getDemoLedger);
  const { authConfigured } = useAuth();
  const initialMode: IncomesMode = authConfigured ? "real" : "mock";
  const [mode, setMode] = useState<IncomesMode>(initialMode);
  const { store: writeStore, revision: writeRevision } = useEntryWrites(mode === "mock");
  const [loadedWriteRevision, setLoadedWriteRevision] = useState(-1);
  const [incomes, setIncomes] = useState<Income[]>(
    initialMode === "mock" ? getDemoLedger().incomes : []
  );
  const [status, setStatus] = useState<IncomesStatus>(
    initialMode === "mock" ? "ready" : "loading"
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Every setState below happens after the await, never synchronously
  // inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (mode !== "real") return;
    let cancelled = false;
    getIncomes()
      .then((rows) => {
        if (cancelled || writeRevision !== writeStore.getSnapshot().revision) return;
        setIncomes(rows);
        setLoadedWriteRevision(writeRevision);
        setStatus("ready");
        setLoadError(null);
      })
      .catch((error) => {
        if (cancelled || writeRevision !== writeStore.getSnapshot().revision) return;
        setIncomes([]);
        setLoadedWriteRevision(writeRevision);
        setStatus("error");
        setLoadError(incomesErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, reloadKey, writeStore, writeRevision]);

  function retryLoad() {
    if (mode !== "real") {
      setIncomes(getDemoLedger().incomes);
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
    setIncomes(getDemoLedger().incomes);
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
    status: mode === "real" && status !== "loading" && loadedWriteRevision !== writeRevision ? ("loading" as const) : status,
    incomes: mode === "mock" ? demo.incomes : incomes,
    setIncomes: mode === "mock" ? setDemoIncomes : setIncomes,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  };
}
