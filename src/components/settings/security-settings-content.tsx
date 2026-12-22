"use client";

// /settings/security: the password lives in the Workspace account (one password for every project), so this page links
// there, and keeps the delete-account danger zone. Without a session (demo mode) the link explains how to sign in.

import { useAuth } from "@/components/providers/auth-provider";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";
import { SettingsSection } from "@/components/settings/settings-section";

export function SecuritySettingsContent() {
  const { ready, user } = useAuth();

  return (
    <>
      <SettingsSection
        title="Change password"
        description={
          ready && !user
            ? "You are in demo mode and not signed in, so there is no password to change. Sign in, then come back to this page"
            : "Your password belongs to your Workspace account and is shared by every project. Change it on the Workspace account page"
        }
      >
        {/* Route handlers that redirect off-site: they need a full navigation, not <Link>. */}
        {/* eslint-disable @next/next/no-html-link-for-pages */}
        {ready && !user ? (
          <a href="/auth/login" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">Sign in to manage security</a>
        ) : (
          <a href="/auth/account" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">Open the Workspace account page to change your password</a>
        )}
        {/* eslint-enable @next/next/no-html-link-for-pages */}
      </SettingsSection>
      {user?.email ? <DeleteAccountSection email={user.email} /> : null}
    </>
  );
}
