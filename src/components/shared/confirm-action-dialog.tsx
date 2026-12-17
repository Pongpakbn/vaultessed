"use client";

// Generic non-destructive confirmation (copy, apply, move). The confirm button is the
// default variant; use ConfirmDeleteDialog when data goes away.
// onConfirm may be async — the dialog closes only after it resolves, with a busy
// state while the request is in flight.

import { Alert } from "@pongpakbn/ui";
import { useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "ยืนยัน",
  busyLabel = "กำลังดำเนินการ…",
  variant = "default",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  /** Label shown while an async onConfirm is in flight. */
  busyLabel?: string;
  /** "destructive" is for ConfirmDeleteDialog; everything else confirms with the default variant. */
  variant?: "default" | "destructive";
  onConfirm: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function handleConfirm() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      onOpenChange(false); // close only after the delete succeeded
    } catch {
      setError("ดำเนินการไม่สำเร็จ กรุณาตรวจข้อความแจ้งเตือนแล้วลองอีกครั้ง");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!lock.current) { setError(""); onOpenChange(next); } }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <Alert role="alert" tone="danger" title={error} />}
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={busy}>ยกเลิก</AlertDialogCancel>
          <AlertDialogAction variant={variant} onClick={handleConfirm} disabled={busy}>
            {busy ? busyLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
