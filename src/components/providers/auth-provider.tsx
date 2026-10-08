"use client";

// Auth context: the signed-in Supabase user plus their profile row.
// Everything the layout shows (display name, login status) and the
// finance math (starting balance) reads from here — never from a
// client-supplied user id.
//
// While Supabase is not configured (pure frontend demo) the provider
// reports no user and the app keeps running on mock data.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { ensureProfile } from "@/lib/data/profiles";
import { withRetries } from "@/lib/retry";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { Profile } from "@/types/finance";

type AuthContextValue = {
  /** False until the initial session check has finished. */
  ready: boolean;
  /** The signed-in Supabase user, or null. */
  user: User | null;
  /** The signed-in user's profile row, or null. */
  profile: Profile | null;
  /** Reloads the profile row from the database. */
  refreshProfile: () => Promise<void>;
  /** Signs the user out and returns to /login. */
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const PROFILE_RETRY_DELAYS_MS = [500, 2000];

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabaseBrowserClient();
  const router = useRouter();
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async () => {
    try {
      // Covers users who signed up before the trigger existed. Retried
      // because the read right after sign-in has been seen to get a
      // one-off 401 that the next attempt does not.
      setProfile(await withRetries(ensureProfile, PROFILE_RETRY_DELAYS_MS));
    } catch (error) {
      // FinanceProvider shows a name from the user's own account
      // meanwhile — surface why instead of hiding it.
      console.warn("[auth] โหลดโปรไฟล์ไม่สำเร็จ:", error);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;

    let cancelled = false;

    // Initial check + subscribe to every later change (login/logout
    // anywhere in the app, token refresh, tab sync). getSession() reads
    // the stored session — no network round-trip; token refreshes and
    // sign-ins still arrive through onAuthStateChange below.
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (cancelled) return;
        const user = data.session?.user ?? null;
        setUser(user);
        if (user) await loadProfile();
        if (!cancelled) setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (cancelled) return;
        setUser(session?.user ?? null);
        if (event === "SIGNED_IN" && session?.user) {
          void loadProfile();
        }
        if (event === "SIGNED_OUT") {
          setProfile(null);
          // Signed out elsewhere (another tab, a revoked refresh token).
          // Nav pages are prefetched and render from the router cache
          // without reaching the proxy, so redirect here instead.
          router.replace("/login");
          router.refresh();
        }
      }
    );

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, [supabase, loadProfile, router]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile();
  }, [user, loadProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    // Context state is cleared by onAuthStateChange; the proxy bounces
    // any app route back to /login on the next navigation.
  }, [supabase]);

  const value = useMemo<AuthContextValue>(
    () => ({ ready, user, profile, refreshProfile, signOut }),
    [ready, user, profile, refreshProfile, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
