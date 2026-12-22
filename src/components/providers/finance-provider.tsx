"use client";

// Profile state shared across the app. The real row comes from the
// AuthProvider (the signed-in user); the mock profile keeps the demo
// mode (no credentials / signed out) coherent. Every table's data now
// lives in its own data layer under @/lib/data and its source hook
// under @/hooks — this provider no longer holds any list data.

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/providers/auth-provider";
import {
  fallbackProfile,
  updateProfileRow as updateOwnProfileRow,
} from "@/lib/data/profiles";
import { mockProfile } from "@/lib/mock-data";
import type { Profile } from "@/types/finance";

type FinanceContextValue = {
  profile: Profile;
  /** Writes to the real profile when signed in, the local mock otherwise. */
  updateProfile: (changes: Pick<Profile, "displayName">) => Promise<void>;
};

/** The name the database gives an account created without one (migrations 003 and 030). */
const DB_DEFAULT_NAME = "ผู้ใช้";

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  // Real profile from the signed-in session; the mock profile keeps the
  // demo (no credentials / signed out) coherent. A signed-in user whose
  // row could not be read sees their own account's name, never the demo.
  const { profile: authProfile, user: authUser, refreshProfile } = useAuth();
  const [demoProfile, setDemoProfile] = useState(mockProfile);
  const accountProfile = useMemo(
    () => (authUser ? fallbackProfile(authUser) : null),
    [authUser]
  );
  const baseProfile = authProfile ?? accountProfile ?? demoProfile;
  // The name comes from the Workspace account (shared by every project); the profiles table name is no longer shown.
  const workspaceName = authUser?.displayName?.trim();
  const profile = useMemo(
    () => {
      const displayName = workspaceName || baseProfile.displayName;
      return { ...baseProfile, displayName: displayName === DB_DEFAULT_NAME ? "User" : displayName };
    },
    [baseProfile, workspaceName]
  );

  const value = useMemo<FinanceContextValue>(
    () => ({
      profile,
      updateProfile: async (changes) => {
        if (authUser) {
          // Real write — the visible profile only changes after the
          // database confirms it.
          await updateOwnProfileRow(changes);
          await refreshProfile();
          return;
        }
        setDemoProfile((prev) => ({ ...prev, ...changes }));
      },
    }),
    [profile, authUser, refreshProfile]
  );

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error("useFinance must be used within a FinanceProvider");
  }
  return context;
}
