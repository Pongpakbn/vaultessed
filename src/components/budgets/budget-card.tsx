"use client";

import { Pencil, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BudgetProgress } from "@/components/budgets/budget-progress";
import { getBudgetStatus, type BudgetStatus } from "@/lib/finance-calc";
import { formatCategory, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export const BUDGET_STATUS_META: Record<
  BudgetStatus,
  { label: string; badgeClass: string }
> = {
  ok: { label: "อยู่ในงบ", badgeClass: "bg-success-soft text-success-strong" },
  warning: { label: "ใกล้เกินงบ", badgeClass: "bg-warning-soft text-warning-strong" },
  over: { label: "เกินงบ", badgeClass: "bg-danger-soft text-danger-strong" },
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
  const statusMeta = BUDGET_STATUS_META[status];
  const hasActions = onEdit !== undefined || onDelete !== undefined;

  return (
    <Card className="h-full">
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-medium">{formatCategory(category)}</p>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge className={cn(statusMeta.badgeClass)}>
              {statusMeta.label}
            </Badge>
            {hasActions ? (
              <span className="flex gap-1">
                {onEdit ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onEdit}
                    aria-label={`แก้ไขงบหมวด${category}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                ) : null}
                {onDelete ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={onDelete}
                    aria-label={`ลบงบหมวด${category}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </span>
            ) : null}
          </div>
        </div>

        <div>
          <p className="text-xl font-semibold tabular-nums">
            {formatCurrency(used)}
            <span className="text-sm font-normal text-muted-foreground">
              {" "}
              / {formatCurrency(limit)}
            </span>
          </p>
          <p
            className={cn(
              "mt-0.5 text-sm tabular-nums",
              remaining < 0 ? "text-danger" : "text-muted-foreground"
            )}
          >
            {remaining < 0
              ? `เกินงบ ${formatCurrency(Math.abs(remaining))}`
              : `คงเหลือ ${formatCurrency(remaining)}`}
          </p>
        </div>

        <BudgetProgress percent={percent} status={status} />
      </CardContent>
    </Card>
  );
}
