"use client";

// Danger zone on /settings/security: permanently deletes the account and
// every record in it. The confirm button stays disabled until the user
// types their own email; the server checks the same thing again.

import { TrashIcon } from "@pongpakbn/icons";
import { useState } from "react";

import { SettingsSection } from "@/components/settings/settings-section";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteConfirmationMatches } from "@/lib/auth";
import { notify } from "@/lib/notify";

export function DeleteAccountSection({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const confirmed = deleteConfirmationMatches(typed, email);

  function changeOpen(next: boolean) {
    if (busy) return;
    setOpen(next);
    setTyped("");
  }

  async function deleteAccount() {
    if (busy || !confirmed) return;
    setBusy(true);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: typed }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        notify.error(data?.message ?? "Could not delete the account. Please try again");
        setBusy(false);
        return;
      }
      // The route already cleared this app's session cookies; a full navigation
      // goes back through the Workspace sign-in.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- /auth/login is a route handler that redirects off-site
      window.location.assign("/auth/login");
    } catch {
      notify.error("Could not reach the server. Check your internet connection and try again");
      setBusy(false);
    }
  }

  return (
    <SettingsSection
      tone="danger"
      title="Delete account"
      description="Permanently delete your account and all data: expenses, income, bills, budgets and settings · this cannot be undone"
    >
      <Button variant="destructive" onClick={() => changeOpen(true)}>
        <TrashIcon className="size-4" />
        Delete this account
      </Button>

      <AlertDialog open={open} onOpenChange={changeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              All data for {email} will be permanently deleted and cannot be recovered. Type this account’s email to confirm
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="delete-account-email">Account email</Label>
            <Input
              id="delete-account-email"
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={email}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={deleteAccount}
              disabled={!confirmed || busy}
            >
              {busy ? "Deleting…" : "Delete account permanently"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  );
}
