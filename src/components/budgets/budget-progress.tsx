"use client";

import { Progress } from "@/components/ui/progress";
import type { BudgetStatus } from "@/lib/finance-calc";

const STATUS_BAR_COLOR: Record<BudgetStatus, string> = {
  ok: "[&_[data-slot=progress-indicator]]:bg-success",
  warning: "[&_[data-slot=progress-indicator]]:bg-warning",
  over: "[&_[data-slot=progress-indicator]]:bg-danger",
};

/**
 * Budget usage progress bar. The bar itself is clamped to 100%, while the
 * label shows the true percentage (which can exceed 100%).
 */
export function BudgetProgress({
  percent,
  status,
}: {
  percent: number;
  status: BudgetStatus;
}) {
  const clamped = Math.min(Math.max(percent, 0), 100);

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs text-muted-foreground">
        <span>ใช้ไปแล้ว</span>
        <span className="font-medium tabular-nums text-foreground">
          {Math.round(percent)}%
        </span>
      </div>
      <Progress
        value={clamped}
        className={STATUS_BAR_COLOR[status]}
        aria-label={`ใช้งบไป ${Math.round(percent)} เปอร์เซ็นต์`}
      />
    </div>
  );
}
