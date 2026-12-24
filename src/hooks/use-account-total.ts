"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/providers/auth-provider";
import { accountsTotal } from "@/lib/account-activity";
import { todayInBangkok } from "@/lib/dates";
import { getFullLedger } from "@/lib/data/full-ledger";
import { getFinancialAccounts } from "@/lib/data/transaction-analysis";
import { getDemoAccounts, getDemoTransfers } from "@/lib/demo-accounts";
import { getDemoLedger } from "@/lib/demo-ledger";
import { financeKeys } from "@/lib/finance-queries";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

export type AccountTotal =
  | { status: "loading" | "hidden" }
  /** Some accounts have an opening balance, `missing` do not: no total yet (it would be partial). */
  | { status: "partial"; missing: number }
  | { status: "ready"; total: number; accounts: number; /** Entries without an account that are in the total. */ unassignedCounted: number };

/** Sum of every account's balance, or why there is none. Pure, for tests. */
export function totalAcrossAccounts(accounts: FinancialAccount[], expenses: Expense[], incomes: Income[], transfers: AccountTransfer[]): AccountTotal {
  const visible = accounts.filter(a => !a.archivedAt);
  if (!visible.length) return { status: "hidden" };
  const result = accountsTotal(accounts, expenses, incomes, transfers, todayInBangkok());
  if (result.status === "none") return { status: "hidden" };
  if (result.status === "missing") return result.missing.length === visible.length ? { status: "hidden" } : { status: "partial", missing: result.missing.length };
  return { status: "ready", total: result.total, accounts: result.accounts, unassignedCounted: result.unassignedCounted };
}

/**
 * Total across accounts for the home page. Reads every row only when every account has an opening
 * balance (that is the only case a total is shown); otherwise one small accounts read. Any failure
 * hides the line: it is extra information, never a reason for an error on the home page.
 */
export function useAccountTotal(
  /** Change it after saving an entry: the total is read again (the old figure stays on screen meanwhile). */
  revision = 0,
): AccountTotal {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  const { data, isError } = useQuery({
    queryKey: financeKeys.accountTotal(demo, revision),
    queryFn: async (): Promise<AccountTotal> => {
      const accounts = demo ? getDemoAccounts() : await getFinancialAccounts();
      const quick = totalAcrossAccounts(accounts, [], [], []);
      // A bank account needs no opening balance when it has statement rows, and only the ledger shows that.
      const mayReadStatement = accounts.some(a => !a.archivedAt && (a.kind ?? "bank") === "bank" && a.openingBalance == null);
      if (quick.status !== "ready" && !mayReadStatement) return quick;
      if (demo) return totalAcrossAccounts(accounts, getDemoLedger().expenses, getDemoLedger().incomes, getDemoTransfers());
      const { expenses, incomes, transfers } = await getFullLedger();
      return totalAcrossAccounts(accounts, expenses, incomes, transfers);
    },
    enabled: ready && (!!user || demo),
    retry: false,
    placeholderData: keepPreviousData,
    // Sample rows change in memory without an API save, so they are read again every time.
    ...(demo ? { staleTime: 0 } : {}),
  });
  if (isError) return { status: "hidden" };
  return data ?? { status: "loading" };
}
