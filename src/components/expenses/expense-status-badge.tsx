import { StatusBadge } from "@/components/shared/status-badge";
import { getStatusLabel } from "@/lib/format";
import { EXPENSE_STATUS_TONE } from "@/lib/status-tone";
import type { ExpenseStatus } from "@/types/finance";

/** Status pill for an expense (รอตรวจสอบ / ยืนยันแล้ว / ยกเลิก). */
export function ExpenseStatusBadge({
  status,
  className,
}: {
  status: ExpenseStatus;
  className?: string;
}) {
  return (
    <StatusBadge tone={EXPENSE_STATUS_TONE[status]} className={className}>
      {getStatusLabel(status)}
    </StatusBadge>
  );
}
