"use client";

import { useEffect } from "react";

import { useQueryFilter } from "@/hooks/use-query-filter";
import { ACCOUNT_FILTER_NONE } from "@/lib/account-kinds";
import { useSelectedAccount } from "@/lib/selected-account";
import type { FinancialAccount } from "@/types/finance";

/**
 * The account filter of a list or report, as `[value, setValue]` like useQueryFilter.
 * - With no `?account=` it is the card chosen for the whole app (all accounts when none is chosen).
 * - A link with `?account=<id>` or `?account=all` filters that way and also becomes the chosen card.
 * - `?account=none` (entries with no account) applies to this page only and never becomes the chosen card.
 * - Picking an account or "all" in the filter changes the chosen card, so every other page follows.
 */
export function useAccountScope(accounts: FinancialAccount[]): [string, (value: string) => void] {
  const [fromUrl, setFromUrl] = useQueryFilter<string>("account", "");
  const { selected, select } = useSelectedAccount(accounts);
  useEffect(() => {
    if (!fromUrl || fromUrl === ACCOUNT_FILTER_NONE || fromUrl === selected) return;
    if (fromUrl === "all" || accounts.some(a => a.id === fromUrl && !a.archivedAt)) select(fromUrl);
  }, [fromUrl, selected, accounts, select]);
  const value = fromUrl || selected;
  function setValue(next: string) {
    if (next === ACCOUNT_FILTER_NONE) { setFromUrl(ACCOUNT_FILTER_NONE); return; }
    setFromUrl("");
    select(next || "all");
  }
  return [value, setValue];
}
