"use client";

import { Button, DataTableToolbar } from "@pongpakbn/ui";
import type { ReactNode } from "react";
import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { LIST_TOOLBAR_CLASS } from "@/components/shared/list-toolbar-class";
import { INCOME_TYPES } from "@/lib/constants";
import { formatMonthLabel } from "@/lib/format";
import { storedLabel } from "@/lib/stored-labels";

/** Search + filter by month and income type, on the design system's DataTableToolbar. Same layout as ExpenseFilters. */
export function IncomeFilters({
  search,
  onSearchChange,
  incomeType,
  onTypeChange,
  month,
  onMonthChange,
  monthOptions,
  onReset,
  accountFilter,
  chips = [],
}: {
  /** Filters in effect (non-default), shown as removable tags under the search bar. */
  chips?: ActiveFilterChip[];
  /** Account select rendered at the end of the toolbar. */
  accountFilter?: ReactNode;
  search: string;
  onSearchChange: (value: string) => void;
  incomeType: string;
  onTypeChange: (value: string) => void;
  /** "all" or "YYYY-MM-01" */
  month: string;
  onMonthChange: (value: string) => void;
  /** "YYYY-MM-01" values, newest first (recentMonthOptions, the same list as the expense filters). */
  monthOptions: string[];
  onReset: () => void;
}) {
  return (
    <DataTableToolbar
      className={LIST_TOOLBAR_CLASS}
      label="Search and filter income"
      foldFilters
      search={{ value: search, onChange: onSearchChange, label: "Search income", placeholder: "Search income…" }}
      filters={[
        {
          id: "month",
          label: "Filter by month",
          value: month,
          onChange: onMonthChange,
          options: [{ value: "all", label: "All months" }, ...monthOptions.map((m) => ({ value: m, label: formatMonthLabel(m.slice(0, 7)) }))],
        },
        {
          id: "type",
          label: "Filter by income type",
          value: incomeType,
          onChange: onTypeChange,
          options: [{ value: "all", label: "All types" }, ...INCOME_TYPES.map((t) => ({ value: t, label: storedLabel(t) }))],
        },
      ]}
      activeFilters={chips.map((chip) => ({ id: chip.key, label: chip.label, onRemove: chip.onRemove }))}
      onResetFilters={chips.length > 1 ? onReset : undefined}
      actions={<>
        {accountFilter}
        {chips.length > 0 ? <Button type="button" variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={onReset}>Clear filters</Button> : null}
      </>}
    />
  );
}
