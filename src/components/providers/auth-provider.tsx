"use client";

// Auth context: the signed-in Workspace user plus their profile row.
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
import { signOut as signOutOfWorkspace } from "@pongpakbn/auth/browser";
import type { AuthUser } from "@pongpakbn/auth";

import { ensureProfile } from "@/lib/data/profiles";
import { withRetries } from "@/lib/retry";
import { getTokenCache } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { sessionEnded } from "@/lib/token-route";
import type { Profile } from "@/types/finance";

type AuthContextValue = {
  /** True when sign-in is enforced here: Supabase is configured and the proxy is not in open local-dev mode. */
  authConfigured: boolean;
  /** False until the initial session check has finished. */
  ready: boolean;
  /** The signed-in Workspace user, or null. */
  user: AuthUser | null;
  /** The signed-in user's profile row, or null. */
  profile: Profile | null;
  /** Reloads the profile row from the database. */
  refreshProfile: () => Promise<void>;
  /** Signs the user out of this app; the browser lands on their Workspace account page. */
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const PROFILE_RETRY_DELAYS_MS = [500, 2000];

/** Fired after the profile picture was saved in the Workspace, so the user is read again. */
export const PROFILE_CHANGED_EVENT = "wds-profile-changed";

export function AuthProvider({ children, authConfigured = isSupabaseConfigured, initialUser = null }: {
  children: ReactNode;
  authConfigured?: boolean;
  /** The user the server already verified for this page: the app draws at once instead of asking who it is first. */
  initialUser?: AuthUser | null;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(!authConfigured || !!initialUser);
  const [user, setUser] = useState<AuthUser | null>(initialUser);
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
      console.warn("[auth] Could not load the profile:", error);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!authConfigured) return;

    let cancelled = false;
    const cache = getTokenCache();

    // The session belongs to the Workspace: ask the token route who is
    // signed in. Rechecked when the tab regains focus, so a sign-out in
    // another project or tab is noticed and this one leaves too.
    const check = async (initial: boolean) => {
      if (!initial) cache.clear();
      const next = await cache.getUser();
      // No user can also mean the check itself failed (offline, server error): keep the page until a check gets an answer.
      if (!next && !initial && !(await sessionEnded())) return;
      if (cancelled) return;
      // Keep the same object while nothing changed (no re-render); a new picture or name replaces it.
      setUser((current) =>
        current?.id === next?.id && current?.avatar === next?.avatar && current?.displayName === next?.displayName ? current : next
      );
      if (next && initial) await loadProfile();
      if (cancelled) return;
      if (initial) setReady(true);
      if (!next && !initial) {
        // Nav pages are prefetched and render from the router cache
        // without reaching the proxy, so redirect here instead.
        setProfile(null);
        router.replace("/auth/login");
        router.refresh();
      }
    };

    // With a user from the server only the profile is left to read, and nothing on screen waits for it.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loadProfile sets state only after its request
    if (initialUser) void loadProfile();
    else void check(true).catch(() => {
      if (!cancelled) setReady(true);
    });
    const onFocus = () => void check(false);
    window.addEventListener("focus", onFocus);
    // The picture was changed from this app: the token was already refreshed, so just read the new user.
    window.addEventListener(PROFILE_CHANGED_EVENT, onFocus);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(PROFILE_CHANGED_EVENT, onFocus);
    };
    // initialUser is only the starting point; the focus check keeps the user current after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authConfigured, loadProfile, router]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile();
  }, [user, loadProfile]);

  // The route clears this app's cookies and sends the browser to the
  // Workspace account page, where the person can sign out everywhere.
  const signOut = useCallback(async () => {
    getTokenCache().clear();
    const ok = await signOutOfWorkspace();
    if (!ok) throw new Error("sign-out failed");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ authConfigured, ready, user, profile, refreshProfile, signOut }),
    [authConfigured, ready, user, profile, refreshProfile, signOut]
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
