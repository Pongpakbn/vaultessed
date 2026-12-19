"use client";

import { Button, DataTableToolbar } from "@pongpakbn/ui";
import type { ReactNode } from "react";
import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { CATEGORIES } from "@/lib/constants";
import { formatMonthLabel, getStatusLabel } from "@/lib/format";
import type { ExpenseStatus } from "@/types/finance";

const STATUS_OPTIONS: ExpenseStatus[] = ["pending", "confirmed", "cancelled"];

/** Search by merchant name + filter by month, category and status, on the design system's DataTableToolbar
 *  (phones fold the dropdowns behind a Filters button; filters in effect show as removable tags).
 *  Pending rows are listed from every month, so the month list is just "all months" while the status filter is "pending". */
export function ExpenseFilters({
  search,
  onSearchChange,
  month,
  onMonthChange,
  monthOptions,
  category,
  onCategoryChange,
  status,
  onStatusChange,
  onReset,
  accountFilter,
  chips = [],
  showStatusFilter = false,
}: {
  /** Filters in effect (non-default), shown as removable tags under the search bar. */
  chips?: ActiveFilterChip[];
  /** Show the status dropdown. Off for normal data (everything is confirmed); on when a non-confirmed row exists or a status filter is already set. */
  showStatusFilter?: boolean;
  /** Account select rendered at the end of the toolbar. */
  accountFilter?: ReactNode;
  search: string;
  onSearchChange: (value: string) => void;
  /** "YYYY-MM-01" */
  month: string;
  onMonthChange: (value: string) => void;
  monthOptions: string[];
  category: string;
  onCategoryChange: (value: string) => void;
  status: ExpenseStatus | "all";
  onStatusChange: (value: ExpenseStatus | "all") => void;
  onReset: () => void;
}) {
  const allMonths = status === "pending";
  const allMonthsOption = { value: "all", label: "ทุกเดือน" };
  return (
    <DataTableToolbar
      className="mb-4 sm:[&_[data-slot=data-table-toolbar-active]]:hidden"
      label="ค้นหาและกรองรายจ่าย"
      foldFilters
      search={{ value: search, onChange: onSearchChange, label: "ค้นหาร้าน ผู้รับเงิน หรือหมายเหตุ", placeholder: "ค้นหาร้าน ผู้รับเงิน หรือหมายเหตุ…" }}
      filters={[
        {
          id: "month",
          label: "เดือน",
          value: allMonths ? "all" : month,
          onChange: onMonthChange,
          options: allMonths ? [allMonthsOption] : [allMonthsOption, ...monthOptions.filter((m) => m !== "all").map((m) => ({ value: m, label: formatMonthLabel(m.slice(0, 7)) }))],
        },
        {
          id: "category",
          label: "หมวดหมู่",
          value: category,
          onChange: onCategoryChange,
          options: [{ value: "all", label: "ทุกหมวดหมู่" }, ...CATEGORIES.map((c) => ({ value: c, label: c === "อื่น ๆ" ? "อื่น ๆ (ยังไม่จัดหมวด)" : c }))],
        },
        ...(showStatusFilter ? [{
          id: "status",
          label: "สถานะ",
          value: status,
          onChange: (value: string) => onStatusChange(value as ExpenseStatus | "all"),
          options: [{ value: "all", label: "ทุกสถานะ" }, ...STATUS_OPTIONS.map((s) => ({ value: s, label: getStatusLabel(s) }))],
        }] : []),
      ]}
      activeFilters={chips.map((chip) => ({ id: chip.key, label: chip.label, onRemove: chip.onRemove }))}
      onResetFilters={chips.length > 1 ? onReset : undefined}
      actions={<>
        {accountFilter}
        {chips.length > 0 ? <Button type="button" variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={onReset}>ล้างตัวกรอง</Button> : null}
      </>}
    />
  );
}
