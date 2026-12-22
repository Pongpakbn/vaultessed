"use client";

import { Button, DataTableToolbar } from "@pongpakbn/ui";
import type { ReactNode } from "react";
import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { LIST_TOOLBAR_CLASS } from "@/components/shared/list-toolbar-class";
import { BILL_DUE_STATE_LABEL, type BillDueState, type BillFilterValues, type BillStatusFilter } from "@/lib/bill-filter";
import { formatCategory, formatCurrency } from "@/lib/format";

/** Search + a filter for every column of the table, on the design system's DataTableToolbar. Same layout as ExpenseFilters. */
export function BillFilters({
  values,
  onChange,
  names,
  amounts,
  categories,
  dueStates,
  chips,
  onReset,
  accountFilter,
}: {
  values: BillFilterValues;
  onChange: { [Key in keyof BillFilterValues]: (value: BillFilterValues[Key]) => void };
  /** Built from the bills on the page, never a fixed list. */
  names: string[];
  amounts: number[];
  categories: string[];
  dueStates: BillDueState[];
  /** Filters in effect, shown as removable tags on phones. */
  chips: ActiveFilterChip[];
  onReset: () => void;
  /** Account select rendered at the end of the toolbar. */
  accountFilter?: ReactNode;
}) {
  return (
    <DataTableToolbar
      className={LIST_TOOLBAR_CLASS}
      label="Search and filter bills"
      foldFilters
      search={{ value: values.search, onChange: onChange.search, label: "Search bills", placeholder: "Search bills…" }}
      filters={[
        {
          id: "name",
          label: "Bill name",
          value: values.name,
          onChange: onChange.name,
          options: [{ value: "all", label: "All bills" }, ...names.map((name) => ({ value: name, label: name }))],
        },
        {
          id: "amount",
          label: "Amount",
          value: values.amount,
          onChange: onChange.amount,
          options: [{ value: "all", label: "Any amount" }, ...amounts.map((amount) => ({ value: String(amount), label: formatCurrency(amount) }))],
        },
        {
          id: "category",
          label: "Category",
          value: values.category,
          onChange: onChange.category,
          options: [{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c, label: formatCategory(c) }))],
        },
        {
          id: "due",
          label: "Due",
          value: values.due,
          onChange: onChange.due,
          options: [{ value: "all", label: "Any due date" }, ...dueStates.map((state) => ({ value: state, label: BILL_DUE_STATE_LABEL[state] }))],
        },
        {
          id: "status",
          label: "Tracking",
          value: values.status,
          onChange: (value) => onChange.status(value as BillStatusFilter),
          options: [{ value: "all", label: "All statuses" }, { value: "active", label: "Tracking on" }, { value: "paused", label: "Tracking paused" }],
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
