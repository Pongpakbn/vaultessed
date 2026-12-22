import { StatusBadge } from "@/components/shared/status-badge";
import { getStatusLabel } from "@/lib/format";
import { EXPENSE_STATUS_TONE } from "@/lib/status-tone";
import { cn } from "@/lib/utils";
import type { ExpenseStatus } from "@/types/finance";

/** Status pill for an expense (Pending / Confirmed / Cancelled). */
export function ExpenseStatusBadge({
  status,
  className,
}: {
  status: ExpenseStatus;
  className?: string;
}) {
  return (
    <StatusBadge
      tone={EXPENSE_STATUS_TONE[status]}
      className={cn(status === "cancelled" && "border border-border-strong/50 text-text-primary", className)}
    >
      {getStatusLabel(status)}
    </StatusBadge>
  );
}
