"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { sortAccounts } from "@/lib/account-kinds";
import { getFinancialAccounts } from "@/lib/data/transaction-analysis";
import { getDemoAccounts } from "@/lib/demo-accounts";
import type { FinancialAccount } from "@/types/finance";

/**
 * Accounts a new entry can be tagged with: not hidden, in the order used everywhere (default first).
 * Accounts are optional information, so a failed read yields an empty list instead of an error.
 */
export function useAccounts(demo: boolean, enabled = true, includeHidden = false): { accounts: FinancialAccount[]; loaded: boolean } {
  const [state, setState] = useState<{ accounts: FinancialAccount[]; loaded: boolean }>({ accounts: [], loaded: false });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    (demo ? Promise.resolve(getDemoAccounts()) : getFinancialAccounts()).then(
      list => { if (active) setState({ accounts: sortAccounts(list.filter(a => includeHidden || !a.archivedAt)), loaded: true }); },
      () => { if (active) setState({ accounts: [], loaded: true }); },
    );
    return () => { active = false; };
  }, [demo, enabled, includeHidden]);
  return state;
}

/** useAccounts for forms that do not know whether they run in sample mode. */
export function useEntryAccounts(includeHidden = false): { accounts: FinancialAccount[]; loaded: boolean; defaultId: string } {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  const result = useAccounts(demo, ready && (!!user || demo), includeHidden);
  return { ...result, defaultId: result.accounts.find(a => a.isDefault)?.id ?? "" };
}
