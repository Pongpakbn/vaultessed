"use client";

import Link from "next/link";
import { useAuth } from "./auth-provider";
import { AppFrameSkeleton } from "@/components/skeletons/app-frame-skeleton";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Do not start data loads or paint a demo identity while real auth is loading. */
export function AuthReadyGate({ children }: { children: React.ReactNode }) {
  const { ready, user } = useAuth();
  // Draw the app frame with skeletons rather than a bare line of text, so the shell does not pop in.
  if (!ready) return <AppFrameSkeleton />;
  if (isSupabaseConfigured && !user) return <main className="flex min-h-svh items-center justify-center"><Link href="/login" className="text-text-link underline">เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง</Link></main>;
  return children;
}
