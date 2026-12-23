"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { DemoBanner } from "@/components/shared/list-page";
import { useAuth } from "@/components/providers/auth-provider";

/**
 * The demo banner, drawn once by the shell in the same place on every page (above the page header).
 * The app is in demo mode when no database is configured; a page can also fall back to sample data on its
 * own (its data source's "mock" mode after a load error), and reports that with useDemoMode so the banner
 * shows there too, with the "connect" button when real mode is possible.
 */
type Report = { active: boolean; canSwitch: boolean };
type Ctx = { report: (r: Report | null, onSwitchToReal?: () => void) => void };

const DemoModeContext = createContext<Ctx | null>(null);

/** Call in a page whose data source can run on sample data. */
export function useDemoMode(active: boolean, onSwitchToReal?: () => void) {
  // Outside the shell (a page rendered on its own in a test) there is no banner to drive: do nothing.
  const report = useContext(DemoModeContext)?.report;
  const handler = useRef(onSwitchToReal);
  useLayoutEffect(() => { handler.current = onSwitchToReal; });
  const canSwitch = !!onSwitchToReal;
  useLayoutEffect(() => {
    report?.({ active, canSwitch }, () => handler.current?.());
  }, [report, active, canSwitch]);
  useLayoutEffect(() => () => report?.(null), [report]);
}

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const { authConfigured } = useAuth();
  const [page, setPage] = useState<Report | null>(null);
  const switchRef = useRef<(() => void) | undefined>(undefined);
  const report = useCallback((r: Report | null, onSwitchToReal?: () => void) => {
    switchRef.current = onSwitchToReal;
    setPage((prev) => (prev?.active === r?.active && prev?.canSwitch === r?.canSwitch ? prev : r));
  }, []);
  const ctx = useMemo(() => ({ report }), [report]);
  const show = !authConfigured || !!page?.active;
  return (
    <DemoModeContext value={ctx}>
      {show ? (
        <DemoBanner
          className="mb-6"
          message={<><span className="sm:hidden">Sample data, nothing is saved</span><span className="max-sm:hidden">You are looking at sample data. Changes are not saved to a real database and disappear when you reload the page</span></>}
          onSwitchToReal={page?.canSwitch ? () => switchRef.current?.() : undefined}
        />
      ) : null}
      {children}
    </DemoModeContext>
  );
}
