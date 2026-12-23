"use client";

import { useAuth } from "./auth-provider";
import { AppFrameSkeleton } from "@/components/skeletons/app-frame-skeleton";

/** Do not start data loads or paint a demo identity while real auth is loading. */
export function AuthReadyGate({ children }: { children: React.ReactNode }) {
  const { ready, user, authConfigured } = useAuth();
  // Draw the app frame with skeletons rather than a bare line of text, so the shell does not pop in.
  if (!ready) return <AppFrameSkeleton />;
  // eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login is a route handler that redirects off-site
  if (authConfigured && !user) return <main className="flex min-h-svh items-center justify-center"><a href="/auth/login" className="text-text-link underline">Your session has expired. Please sign in again</a></main>;
  return children;
}
