"use client";

import { useState } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { cashWallets, createCashWallet, defaultCashWalletId } from "@/lib/cash-account";
import { addDemoAccount, getDemoAccounts } from "@/lib/demo-accounts";

/**
 * The account of an entry form. A new entry is typed by hand only for cash (bank rows come from statements), so in
 * `cashOnly` mode the bank accounts are not offered: one wallet is used without asking, several are listed, and none
 * is created when the entry is saved. Editing keeps the row's own account.
 */
export function useEntryAccountChoice({ cashOnly, editing, currentAccountId }: { cashOnly: boolean; editing: boolean; currentAccountId: string }) {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  const { accounts: allAccounts, loaded, defaultId } = useEntryAccounts();
  const accounts = cashOnly ? cashWallets(allAccounts) : allAccounts;
  // "" = untouched (the row's own account when editing, else the default), "none" = no account.
  const [choice, setChoice] = useState("");
  const fallbackId = cashOnly ? defaultCashWalletId(allAccounts) : defaultId;
  const accountId = choice === "none" ? "" : choice || (editing ? currentAccountId : fallbackId);

  /** Picking "no account" is only possible outside cash mode, where a wallet is always used. */
  const choose = (id: string) => { if (id || !cashOnly) setChoice(id || "none"); };

  /** The id to save with. In cash mode with no wallet yet, creates "Cash" first. */
  async function accountIdForSave(): Promise<string> {
    if (accountId || !cashOnly) return accountId;
    if (!loaded) throw new Error("Accounts are still loading. Wait a moment and save again");
    if (demo) {
      const existing = defaultCashWalletId(getDemoAccounts().filter(a => !a.archivedAt));
      if (existing) return existing;
      const baseName = getDemoAccounts().some(a => a.name === "Cash") ? "Cash (new)" : "Cash";
      addDemoAccount({ name: baseName, kind: "cash", institution: null, numberLast4: null, statementDay: null, dueDay: null });
      return defaultCashWalletId(getDemoAccounts().filter(a => !a.archivedAt));
    }
    return createCashWallet();
  }

  return {
    accounts,
    accountId,
    choice,
    choose,
    // One wallet needs no question; with none, the wallet is made on save.
    showSelect: cashOnly ? accounts.length > 1 : accounts.length > 0,
    accountIdForSave,
  };
}
