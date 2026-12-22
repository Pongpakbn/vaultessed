"use client";

import { useQuery } from "@tanstack/react-query";

import { getFinancialSettings } from "@/lib/data/financial-settings";
import { DEMO_INCOME_DAY } from "@/lib/demo-finance";
import { financeKeys } from "@/lib/finance-queries";

/**
 * The payday from Settings, which decides the dates a "month" covers. Wait for `ready` before drawing a month: otherwise
 * the page draws the calendar month and then jumps to the payday cycle. Settings are optional, so a failed read counts as
 * "no payday set" (the calendar month) instead of an error.
 */
export function useIncomeDay(demo: boolean): { incomeDay: number | null; ready: boolean } {
  const settings = useQuery({ queryKey: financeKeys.settings, queryFn: getFinancialSettings, enabled: !demo, retry: false });
  if (demo) return { incomeDay: DEMO_INCOME_DAY, ready: true };
  return { incomeDay: settings.data?.incomeDay ?? null, ready: !settings.isPending };
}
