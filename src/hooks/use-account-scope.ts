"use client";

import { useQueryFilter } from "@/hooks/use-query-filter";

/**
 * The account filter of one list or report, as `[value, setValue]` like useQueryFilter.
 * It lives in the page's `?account=` and nowhere else: "all" (no param), an account id, or "none" (entries with no
 * account). It never carries over to another page, so the dashboard and every other page always show every account.
 */
export function useAccountScope(): [string, (value: string) => void] {
  const [value, setValue] = useQueryFilter<string>("account", "all");
  return [value, setValue];
}
