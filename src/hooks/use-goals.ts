"use client";

import { useQuery } from "@tanstack/react-query";

import type { SavingsGoal } from "@/types/finance";

export const goalsKeys = {
  all: ["goals"] as const,
  list: (demo: boolean) => ["goals", "list", demo ? "demo" : "live"] as const,
};

/** The goals list, cached by TanStack Query. `list` is the live API call, or the in-memory sample in demo mode. */
export function useGoalsQuery(list: () => Promise<SavingsGoal[]>, { demo, enabled }: { demo: boolean; enabled: boolean }) {
  return useQuery({ queryKey: goalsKeys.list(demo), queryFn: list, enabled });
}
