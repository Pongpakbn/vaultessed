"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { ApiError, onApiSave } from "@/lib/api-client";
import { refreshFinanceData } from "@/lib/finance-queries";

/** Retry network blips and 5xx once or twice; a 4xx or a known "not installed" answer will not change on retry. */
function shouldRetry(failureCount: number, error: Error) {
  if (failureCount >= 2) return false;
  if (error.name === "GoalsMigrationMissingError") return false;
  // The finance data layers wrap ApiError in their own error with a `kind`; only "database" (5xx, network) can pass.
  if ("kind" in error && error.kind !== "database") return false;
  return !(error instanceof ApiError && error.status < 500);
}

/** Keyed by user, so nobody is ever shown rows cached for another account. */
export function QueryProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <UserQueryProvider key={user?.id ?? "signed-out"}>{children}</UserQueryProvider>;
}

function UserQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: false } } }));
  useEffect(() => onApiSave(() => refreshFinanceData(client)), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
