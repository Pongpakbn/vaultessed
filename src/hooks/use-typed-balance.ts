"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/providers/auth-provider";
import { getFinancialSettings } from "@/lib/data/financial-settings";
import { financeKeys } from "@/lib/finance-queries";
import type { FinancialSettings } from "@/types/finance";

/** The saved finance settings, for forms that compare an entry with the typed balance. Null in demo mode, before setup and when they cannot be read. */
export function useTypedBalance(): FinancialSettings | null {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: financeKeys.settings, queryFn: getFinancialSettings, enabled: !!user, retry: false });
  return user ? data ?? null : null;
}
