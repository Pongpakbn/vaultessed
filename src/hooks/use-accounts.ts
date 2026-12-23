"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { sortAccounts } from "@/lib/account-kinds";
import { getFinancialAccounts } from "@/lib/data/transaction-analysis";
import { getDemoAccounts } from "@/lib/demo-accounts";
import { financeKeys } from "@/lib/finance-queries";
import type { FinancialAccount } from "@/types/finance";

/**
 * Accounts a new entry can be tagged with: not hidden, in the order used everywhere (default first).
 * Accounts are optional information, so a failed read yields an empty list instead of an error.
 */
export function useAccounts(demo: boolean, enabled = true, includeHidden = false): { accounts: FinancialAccount[]; loaded: boolean } {
  const { data, isPending } = useQuery({
    queryKey: financeKeys.accounts(demo),
    queryFn: async () => (demo ? getDemoAccounts() : getFinancialAccounts()),
    enabled,
    retry: false,
    // Sample accounts change in memory without an API save, so they are read again every time.
    ...(demo ? { staleTime: 0 } : {}),
  });
  const accounts = useMemo(() => sortAccounts((data ?? []).filter(a => includeHidden || !a.archivedAt)), [data, includeHidden]);
  return { accounts, loaded: !isPending };
}

/** useAccounts for forms that do not know whether they run in sample mode. */
export function useEntryAccounts(includeHidden = false): { accounts: FinancialAccount[]; loaded: boolean; defaultId: string } {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  const result = useAccounts(demo, ready && (!!user || demo), includeHidden);
  return { ...result, defaultId: result.accounts.find(a => a.isDefault)?.id ?? "" };
}
