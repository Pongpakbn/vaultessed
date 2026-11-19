"use client";

// The edit/delete icon-button pair every row list offers — shared by
// the desktop table cells and mobile cards of expenses, incomes and
// bills, and by the budget cards. One implementation, one a11y rule:
// callers pass item-specific accessible labels.


import { EditIcon, TrashIcon } from "@pongpakbn/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RowActions({
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
  className,
  readOnly = false,
  onAnalyze,
}: {
  onEdit: () => void;
  onDelete: () => void;
  /** Accessible label for the edit button, e.g. "แก้ไขรายการ อาหาร". */
  editLabel: string;
  /** Accessible label for the delete button. */
  deleteLabel: string;
  className?: string;
  readOnly?: boolean;
  onAnalyze?: () => void;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {onAnalyze && <Button variant="outline" size="sm" onClick={onAnalyze}>จัดการรายการ</Button>}
      {readOnly ? <span className="text-xs text-text-secondary">Statement · อ่านอย่างเดียว</span> : <Button
        variant="ghost"
        size="icon"
        onClick={onEdit}
        aria-label={editLabel}
      >
        <EditIcon className="size-4" />
      </Button>}
      <Button
        variant="ghost"
        size="icon"
        className="text-feedback-danger-foreground"
        onClick={onDelete}
        aria-label={deleteLabel}
      >
        <TrashIcon className="size-4" />
      </Button>
    </div>
  );
}
