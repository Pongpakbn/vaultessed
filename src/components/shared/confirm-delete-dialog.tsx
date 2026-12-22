"use client";

// Delete confirmation shared by every list page: ConfirmActionDialog with the danger
// colour, like the red trash icon that opened it, because the action cannot be undone.

import type { ComponentProps } from "react";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";

type Props = Omit<ComponentProps<typeof ConfirmActionDialog>, "variant">;

export function ConfirmDeleteDialog({ confirmLabel = "Delete", busyLabel = "Deleting…", ...props }: Props) {
  return <ConfirmActionDialog variant="destructive" confirmLabel={confirmLabel} busyLabel={busyLabel} {...props} />;
}
