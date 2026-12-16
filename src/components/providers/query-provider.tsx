"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { ApiError } from "@/lib/api-client";

/** Retry network blips and 5xx once or twice; a 4xx or a known "not installed" answer will not change on retry. */
function shouldRetry(failureCount: number, error: Error) {
  if (failureCount >= 2) return false;
  if (error.name === "GoalsMigrationMissingError") return false;
  return !(error instanceof ApiError && error.status < 500);
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: false } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
