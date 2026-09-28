import { Badge } from "@/components/ui/badge";
import { getStatusColor, getStatusLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ExpenseStatus } from "@/types/finance";

/** Colored badge for an expense status (รอตรวจสอบ / ยืนยันแล้ว / ยกเลิก). */
export function ExpenseStatusBadge({
  status,
  className,
}: {
  status: ExpenseStatus;
  className?: string;
}) {
  return (
    <Badge className={cn(getStatusColor(status), className)}>
      {getStatusLabel(status)}
    </Badge>
  );
}
