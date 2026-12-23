"use client";

// /settings: the signed-in account (with logout) and the editable display
// name, stored per user when signed in and in the local mock in demo mode.

import { displayEmail } from "@/lib/user-email";
import { useState, type FormEvent } from "react";

import { ProfileAvatar } from "@/components/layout/profile-avatar";
import { ProfileManager } from "@/components/layout/profile-manager";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@pongpakbn/ui";
import { notify } from "@/lib/notify";

export function ProfileSettingsContent() {
  const { profile } = useFinance();
  // Remount the form when the real profile replaces the demo
  // fallback (different id) — the clean "reset state when the
  // identity changes", without a setState-in-effect sync.
  return <ProfileSettingsForm key={profile.id} />;
}

function ProfileSettingsForm() {
  const { profile, updateProfile } = useFinance();
  const { user } = useAuth();
  const shownEmail = displayEmail(user?.email);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (!displayName.trim()) {
      setNameError("Enter a display name");
      return;
    }
    setNameError(null);

    setSaving(true);
    try {
      await updateProfile({ displayName: displayName.trim() });
      notify.success("Display name saved");
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "Could not save. Please try again");
      notify.error(
        error instanceof Error
          ? `Could not save: ${error.message}`
          : "Could not save. Please try again"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SettingsSection
        title="Account"
        description={
          user
            ? "The Supabase account you are using"
            : "You are not signed in. Any changes are for demonstration only"
        }
      >
        <div>
          {user ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <ProfileAvatar avatar={user.avatar} name={profile.displayName} className="size-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {profile.username
                    ? `Username: ${profile.username}`
                    : (shownEmail ?? "Unknown email")}
                </p>
                {profile.username && shownEmail ? (
                  <p className="mt-0.5 truncate text-xs text-text-secondary">
                    Email: {shownEmail}
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-text-secondary">
                  Your name and cat picture are the same in every project that uses this Workspace account
                </p>
              </div>
              <Button type="button" variant="outline" onClick={() => setManageOpen(true)}>Manage profile</Button>
              <ProfileManager open={manageOpen} onOpenChange={setManageOpen} user={user} />
            </div>
          ) : (
            <p className="text-sm text-text-secondary">
              Sign up or sign in to save real data
              {/* Route handlers that redirect off-site: they need a full navigation, not <Link>. */}
              {/* eslint-disable @next/next/no-html-link-for-pages */}
              <a href="/auth/login?next=/settings" className="ml-2 inline-flex min-h-11 items-center text-text-brand underline">Sign in</a>
              <a href="/auth/login" className="ml-2 inline-flex min-h-11 items-center text-text-brand underline">Sign up</a>
              {/* eslint-enable @next/next/no-html-link-for-pages */}
            </p>
          )}
        </div>
      </SettingsSection>

      {user ? null : (
      <SettingsSection
        title="Profile"
        description={`The name shown on the dashboard${user ? "" : " (demo mode)"}`}
      >
        <form
          onSubmit={handleSaveProfile}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          noValidate
        >
          <Field label="Display name" id="display-name" required error={nameError || undefined} className="flex-1">
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </Field>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </form>
      </SettingsSection>
      )}
    </>
  );
}
