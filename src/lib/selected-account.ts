"use client";

import { useCallback, useSyncExternalStore } from "react";

import { ALL_ACCOUNTS, HOME_ACCOUNT_STORAGE_KEY } from "@/lib/home-account-view";
import type { FinancialAccount } from "@/types/finance";

// The one account chosen for the whole app (the wallet page, the home tabs, list filters, reports, bills).
// Kept on this device only, under the key the home tabs already used, so an earlier choice carries over.

const listeners = new Set<() => void>();
let memory: string | null = null; // fallback when localStorage is blocked

function read(): string | null {
  try { return window.localStorage.getItem(HOME_ACCOUNT_STORAGE_KEY); } catch { return memory; }
}

export function setSelectedAccount(id: string): void {
  memory = id;
  try {
    if (id === ALL_ACCOUNTS) window.localStorage.removeItem(HOME_ACCOUNT_STORAGE_KEY);
    else window.localStorage.setItem(HOME_ACCOUNT_STORAGE_KEY, id);
  } catch { /* blocked storage: keep it for this visit */ }
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another browser tab changed it.
  const onStorage = (event: StorageEvent) => { if (event.key === HOME_ACCOUNT_STORAGE_KEY || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

/** The stored id if it is one of the visible accounts, otherwise all accounts. Pure, for tests. */
export function resolveSelectedAccount(stored: string | null, accounts: FinancialAccount[]): string {
  return stored && accounts.some(a => a.id === stored && !a.archivedAt) ? stored : ALL_ACCOUNTS;
}

/** The raw stored value (null on the server and before anything was chosen). */
export function useStoredAccount(): string | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/**
 * The selected account checked against `accounts` (an id that is hidden, deleted or from sample mode reads as
 * all accounts), and the setter. Pass every account you know, hidden ones included: only visible ones count.
 */
export function useSelectedAccount(accounts: FinancialAccount[]): { selected: string; account: FinancialAccount | null; select: (id: string) => void } {
  const stored = useStoredAccount();
  const selected = resolveSelectedAccount(stored, accounts);
  const select = useCallback((id: string) => setSelectedAccount(id), []);
  return { selected, account: selected === ALL_ACCOUNTS ? null : accounts.find(a => a.id === selected) ?? null, select };
}
