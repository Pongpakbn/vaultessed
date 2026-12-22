"use client";

import { ArrowDownIcon, ArrowUpIcon } from "@pongpakbn/icons";
import { FieldSelect } from "@/components/shared/field-select";
import { Button } from "@/components/ui/button";
import type { SortState } from "@/lib/table-sort";

/**
 * Sorting for the phone layout of a list table, where the cards have no column headers to press. It drives the same
 * `onSort` as ColumnHeader: picking another column sorts by it, and the arrow presses the current column again to flip it.
 */
export function MobileSort<Column extends string>({ columns, sort, onSort }: {
  columns: readonly { column: Column; label: string }[];
  sort: SortState<Column>;
  onSort: (column: Column) => void;
}) {
  const ascending = sort.direction === "asc";
  return (
    <div className="flex items-center gap-2 border-b px-4 py-3 md:hidden">
      <FieldSelect
        className="min-w-0 flex-1"
        prefix="Sort by"
        aria-label="Sort by"
        value={sort.column}
        onValueChange={value => { if (value !== sort.column) onSort(value as Column); }}
        options={columns.map(({ column, label }) => ({ value: column, label }))}
      />
      <Button variant="outline" size="icon" onClick={() => onSort(sort.column)} aria-label={ascending ? "Ascending. Press to reverse" : "Descending. Press to reverse"}>
        {ascending ? <ArrowUpIcon className="size-4" aria-hidden="true" /> : <ArrowDownIcon className="size-4" aria-hidden="true" />}
      </Button>
    </div>
  );
}
