"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { accountBalance } from "@/lib/account-activity";
import { getExpenses } from "@/lib/data/expenses";
import { getIncomes } from "@/lib/data/incomes";
import { getAccountTransfers, getFinancialAccounts } from "@/lib/data/transaction-analysis";
import { getDemoAccounts, getDemoTransfers } from "@/lib/demo-accounts";
import { getDemoLedger } from "@/lib/demo-ledger";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

export type AccountTotal =
  | { status: "loading" | "hidden" }
  /** Some accounts have an opening balance, `missing` do not: no total yet (it would be partial). */
  | { status: "partial"; missing: number }
  | { status: "ready"; total: number; accounts: number };

/** Sum of every account's balance, or why there is none. Pure, for tests. */
export function totalAcrossAccounts(accounts: FinancialAccount[], expenses: Expense[], incomes: Income[], transfers: AccountTransfer[]): AccountTotal {
  if (!accounts.length) return { status: "hidden" };
  const missing = accounts.filter(a => a.openingBalance == null).length;
  if (missing === accounts.length) return { status: "hidden" };
  if (missing > 0) return { status: "partial", missing };
  const total = accounts.reduce((sum, a) => sum + Math.round((accountBalance(a, expenses, incomes, transfers) ?? 0) * 100), 0) / 100;
  return { status: "ready", total, accounts: accounts.length };
}

/**
 * Total across accounts for the home page. Reads every row only when every account has an opening
 * balance (that is the only case a total is shown); otherwise one small accounts read. Any failure
 * hides the line: it is extra information, never a reason for an error on the home page.
 */
export function useAccountTotal(): AccountTotal {
  const { user, ready } = useAuth();
  const demo = ready && !user && !isSupabaseConfigured;
  const [result, setResult] = useState<AccountTotal>({ status: "loading" });
  useEffect(() => {
    if (!ready || (!user && !demo)) return;
    let cancelled = false;
    (async () => {
      const accounts = demo ? getDemoAccounts() : await getFinancialAccounts();
      const quick = totalAcrossAccounts(accounts, [], [], []);
      if (quick.status !== "ready") return quick;
      if (demo) return totalAcrossAccounts(accounts, getDemoLedger().expenses, getDemoLedger().incomes, getDemoTransfers());
      const [expenses, incomes, transfers] = await Promise.all([getExpenses("all"), getIncomes(), getAccountTransfers()]);
      return totalAcrossAccounts(accounts, expenses, incomes, transfers);
    })().then(
      value => { if (!cancelled) setResult(value); },
      () => { if (!cancelled) setResult({ status: "hidden" }); },
    );
    return () => { cancelled = true; };
  }, [ready, user, demo]);
  return result;
}
