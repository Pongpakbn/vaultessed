"use client";

// The number of expenses waiting for review, for the navigation badge.
// One head-only count query on sign-in, on every route change, and
// when the tab regains focus (LINE slips arrive while the app is in
// the background); screens that review items call refresh() after a
// write.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/providers/auth-provider";
import { countPendingExpenses } from "@/lib/data/expenses";
import { mockExpenses } from "@/lib/mock-data";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type PendingCountValue = {
  /** null until the first count arrives, or when it cannot be read. */
  count: number | null;
  refresh: () => void;
};

const MOCK_PENDING_COUNT = mockExpenses.filter((e) => e.status === "pending").length;

const PendingCountContext = createContext<PendingCountValue>({
  count: null,
  refresh: () => {},
});

export function PendingCountProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [count, setCount] = useState<number | null>(
    isSupabaseConfigured ? null : MOCK_PENDING_COUNT
  );
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!isSupabaseConfigured || !user) return;
    let cancelled = false;
    countPendingExpenses()
      .then((next) => {
        if (!cancelled) setCount(next);
      })
      .catch(() => {
        if (!cancelled) setCount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, pathname, tick]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const value = useMemo(
    () => ({ count: user || !isSupabaseConfigured ? count : null, refresh }),
    [count, refresh, user]
  );
  return (
    <PendingCountContext.Provider value={value}>
      {children}
    </PendingCountContext.Provider>
  );
}

export function usePendingCount(): PendingCountValue {
  return useContext(PendingCountContext);
}
