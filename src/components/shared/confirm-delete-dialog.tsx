"use client";

// Generic delete-confirmation dialog shared by every list page.
// onConfirm may be async (database delete) — the dialog closes only
// after it resolves, with a busy state while the request is in flight.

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

export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "ลบ",
  busyLabel = "กำลังลบ…",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  /** Label shown while an async onConfirm is in flight. */
  busyLabel?: string;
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
        {error && <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>ยกเลิก</AlertDialogCancel>
          {/* Danger colour, like the red trash icon that opened this dialog: the action cannot be undone. */}
          <AlertDialogAction variant="destructive" onClick={handleConfirm} disabled={busy}>
            {busy ? busyLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
