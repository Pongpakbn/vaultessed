"use client";

import { EditIcon, TrashIcon } from "@pongpakbn/icons";
import { ActionMenu, UsageMeter } from "@pongpakbn/ui";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { getBudgetStatus, type BudgetStatus } from "@/lib/finance-calc";
import { formatCategory, formatCurrency } from "@/lib/format";
import { BUDGET_STATUS_TONE } from "@/lib/status-tone";
import { cn } from "@/lib/utils";

export const BUDGET_STATUS_LABEL: Record<BudgetStatus, string> = {
  ok: "On track",
  warning: "Almost used up",
  over: "Over budget",
};

/** One budget card: category, limit, used, remaining, progress, and status. */
export function BudgetCard({
  category,
  limit,
  used,
  onEdit,
  onDelete,
}: {
  category: string;
  limit: number;
  used: number;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const remaining = limit - used;
  const percent = limit > 0 ? (used / limit) * 100 : 0;
  const status = getBudgetStatus(percent);

  return (
    <Card className="h-full">
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-heading-sm">{formatCategory(category)}</h2>
          <div className="flex shrink-0 items-center gap-1.5">
            <StatusBadge tone={BUDGET_STATUS_TONE[status]}>
              {BUDGET_STATUS_LABEL[status]}
            </StatusBadge>
            {/* The same "…" menu as bills, goals and accounts cards. */}
            {onEdit && onDelete ? (
              <ActionMenu
                label={`Options for the ${formatCategory(category)} budget`}
                items={[
                  { label: "Edit budget", icon: <EditIcon />, onSelect: onEdit },
                  { label: "Delete budget", icon: <TrashIcon />, destructive: true, onSelect: onDelete },
                ]}
              />
            ) : null}
          </div>
        </div>

        <div>
          <p className="text-heading-sm tabular-nums">
            {formatCurrency(used)}
            <span className="text-sm font-normal text-text-secondary">
              {" "}
              / {formatCurrency(limit)}
            </span>
          </p>
          <p
            className={cn(
              "mt-0.5 text-sm tabular-nums",
              remaining < 0 ? "text-feedback-danger-foreground" : "text-text-secondary"
            )}
          >
            {remaining < 0
              ? `${formatCurrency(Math.abs(remaining))} over budget`
              : `${formatCurrency(remaining)} left`}
          </p>
        </div>

        <UsageMeter label={(percent) < 0 ? "Net refund" : "Used"} value={percent} max={100} />
      </CardContent>
    </Card>
  );
}
