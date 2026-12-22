"use client";

import { Alert } from "@pongpakbn/ui";
import { useRef, useState } from "react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";

type Action = {
  title: string;
  description: string;
  confirmLabel?: string;
  /** Discards or deletes something: the confirm button takes the danger colour, like ConfirmDeleteDialog. */
  destructive?: boolean;
  successMessage?: string;
  action: () => void | Promise<void>;
};

/** Capture the reviewed values when requesting confirmation, before any write. */
export function useConfirmedAction() {
  const [pending, setPending] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  function request(action: Action) {
    if (lock.current) return;
    setError("");
    setPending(action);
  }
  async function confirm() {
    if (!pending || lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await pending.action();
      if (pending.successMessage) notify.success(pending.successMessage);
      setPending(null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not save. Please try again";
      setError(message);
      notify.error(message, { id: "confirmed-action-error" });
    } finally { lock.current = false; setBusy(false); }
  }
  return {
    request,
    busy,
    confirmation: <AlertDialog open={pending !== null} onOpenChange={open => { if (!open && !lock.current) { setPending(null); setError(""); } }}>
      <AlertDialogContent><AlertDialogHeader>
        <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
        <AlertDialogDescription className="whitespace-pre-line">{pending?.description}</AlertDialogDescription>
      </AlertDialogHeader>
        {error && <Alert role="alert" tone="danger" title={error} />}
        <AlertDialogFooter><AlertDialogCancel variant="ghost" disabled={busy}>Cancel</AlertDialogCancel><Button type="button" variant={pending?.destructive ? "destructive" : "default"} disabled={busy} onClick={() => void confirm()}>{busy ? "Working…" : pending?.confirmLabel ?? "Confirm and save"}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>,
  };
}
