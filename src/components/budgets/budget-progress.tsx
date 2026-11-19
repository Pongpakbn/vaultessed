"use client";

import { Progress } from "@/components/ui/progress";
import type { BudgetStatus } from "@/lib/finance-calc";
import { BUDGET_STATUS_TONE, type StatusTone } from "@/lib/status-tone";

const TONE_BAR_COLOR: Record<StatusTone, string> = {
  success: "[&_[data-slot=progress-indicator]]:bg-feedback-success-solid",
  warning: "[&_[data-slot=progress-indicator]]:bg-feedback-warning-solid",
  danger: "[&_[data-slot=progress-indicator]]:bg-feedback-danger-solid",
  info: "[&_[data-slot=progress-indicator]]:bg-feedback-info-solid",
  neutral: "[&_[data-slot=progress-indicator]]:bg-text-secondary",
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
      <div className="flex items-baseline justify-between text-xs text-text-secondary">
        <span>{percent < 0 ? "เงินคืนสุทธิ" : "ใช้ไปแล้ว"}</span>
        <span className="font-medium tabular-nums text-text-primary">
          {Math.round(percent)}%
        </span>
      </div>
      <Progress
        value={clamped}
        className={TONE_BAR_COLOR[BUDGET_STATUS_TONE[status]]}
        aria-label={`ใช้งบไป ${Math.round(percent)} เปอร์เซ็นต์`}
      />
    </div>
  );
}
