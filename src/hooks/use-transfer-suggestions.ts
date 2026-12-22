"use client";

import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { findTransferSuggestions, type TransferSuggestions } from "@/lib/transfer-matching";
import { getFullLedger } from "@/lib/data/full-ledger";
import { clearTransferDismissals, dismissTransferMatch, getFinancialAccounts, getTransferMatchData } from "@/lib/data/transaction-analysis";
import { todayInBangkok } from "@/lib/dates";
import { getDemoAccounts } from "@/lib/demo-accounts";
import { getDemoLedger } from "@/lib/demo-ledger";
import type { FinancialAccount } from "@/types/finance";

const monthsBack = (today: string, months: number) => {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 - months, d)).toISOString().slice(0, 10);
};

export type TransferSuggestionState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; suggestions: TransferSuggestions; accounts: FinancialAccount[]; dismissalsSaved: boolean; demo: boolean };

/**
 * Transfer suggestions over the last 12 months. Needs accounts, so it stays empty for someone with fewer than two.
 * `dismiss` hides a suggestion at once and remembers it in the database when migration 046 is there.
 */
export function useTransferSuggestions(): TransferSuggestionState & { reload: () => void; dismiss: (expenseId: string | null, incomeId: string | null) => Promise<string | null>; clearDismissals: () => Promise<void> } {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  const [state, setState] = useState<TransferSuggestionState>({ status: "loading" });
  const [local, setLocal] = useState<{ expenseId: string | null; incomeId: string | null }[]>([]);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    if (!ready || (!user && !demo)) return;
    let active = true;
    (async () => {
      const accounts = demo ? getDemoAccounts() : await getFinancialAccounts();
      if (accounts.filter(a => !a.archivedAt).length < 2) return { accounts, expenses: [], incomes: [], extra: { paidExpenseIds: new Set<string>(), dismissals: [], dismissalsAvailable: true } };
      const [expenses, incomes, extra] = demo
        ? [getDemoLedger().expenses, getDemoLedger().incomes, { paidExpenseIds: new Set<string>(), dismissals: [], dismissalsAvailable: false }] as const
        : await Promise.all([getFullLedger(), getTransferMatchData()]).then(([ledger, matchData]) => [ledger.expenses, ledger.incomes, matchData] as const);
      return { accounts, expenses, incomes, extra };
    })().then(({ accounts, expenses, incomes, extra }) => {
      if (!active) return;
      const today = todayInBangkok();
      const suggestions = findTransferSuggestions({ expenses, incomes, accounts, paidExpenseIds: extra.paidExpenseIds, dismissals: [...extra.dismissals, ...local], today, windowStart: monthsBack(today, 12) });
      setState({ status: "ready", suggestions, accounts, dismissalsSaved: extra.dismissalsAvailable, demo });
    }, () => { if (active) setState({ status: "error" }); });
    return () => { active = false; };
    // `local` is deliberately read when the data reloads; hiding a suggestion reloads through `dismiss`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user, demo, revision]);
  async function dismiss(expenseId: string | null, incomeId: string | null): Promise<string | null> {
    setLocal(current => [...current, { expenseId, incomeId }]);
    setState(current => current.status === "ready" ? { ...current, suggestions: hideDismissed(current.suggestions, expenseId, incomeId) } : current);
    if (demo) return null;
    try { await dismissTransferMatch(expenseId, incomeId); return null; }
    catch (cause) { return cause instanceof Error ? cause.message : "Could not remember the dismissal"; }
  }
  async function clearDismissals() {
    setLocal([]);
    if (!demo) await clearTransferDismissals();
    reload();
  }
  return { ...state, reload, dismiss, clearDismissals };
}

function hideDismissed(s: TransferSuggestions, expenseId: string | null, incomeId: string | null): TransferSuggestions {
  const samePair = (p: { expense: { id: string }; income: { id: string } }) => p.expense.id === expenseId && p.income.id === incomeId;
  const sameLeg = (id: string) => id === (expenseId ?? incomeId) && !(expenseId && incomeId);
  return { confident: s.confident.filter(p => !samePair(p)), ambiguous: s.ambiguous.filter(p => !samePair(p)), singles: s.singles.filter(x => !sameLeg(x.row.id)) };
}
