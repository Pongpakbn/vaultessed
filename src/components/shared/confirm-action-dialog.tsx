"use client";

// Generic non-destructive confirmation (copy, apply, move). The confirm button is the
// default variant; use ConfirmDeleteDialog when data goes away.
// onConfirm may be async — the dialog closes only after it resolves, with a busy
// state while the request is in flight.

import { ConfirmDialog } from "@pongpakbn/ui";
import type { ReactNode } from "react";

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
  description: ReactNode;
  confirmLabel?: string;
  /** Label shown while an async onConfirm is in flight. */
  busyLabel?: string;
  /** "destructive" is for ConfirmDeleteDialog; everything else confirms with the default variant. */
  variant?: "default" | "destructive";
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      busyLabel={busyLabel}
      tone={variant === "destructive" ? "danger" : "default"}
      errorMessage="ดำเนินการไม่สำเร็จ กรุณาตรวจข้อความแจ้งเตือนแล้วลองอีกครั้ง"
      onConfirm={onConfirm}
    />
  );
}
