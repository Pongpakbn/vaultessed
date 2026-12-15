"use client";

import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "@/components/shared/app-icons";
import { TableHead } from "@/components/ui/table";

type Props = {
  label: string;
  /** null: not the sorted column. */
  sortDirection: "asc" | "desc" | null;
  onSort: () => void;
  align?: "left" | "right";
};

/** A table header cell that sorts when pressed: up-down chevrons while unsorted, an arrow once it is the sorted column. */
export function ColumnHeader({ label, sortDirection, onSort, align = "left" }: Props) {
  return <TableHead aria-sort={sortDirection === "asc" ? "ascending" : sortDirection === "desc" ? "descending" : "none"} className={align === "right" ? "text-right" : undefined}>
    <button type="button" onClick={onSort} className={align === "right" ? "inline-flex flex-row-reverse items-center gap-1 font-medium" : "inline-flex items-center gap-1 font-medium"}>
      {label}
      {sortDirection === "asc" ? <ArrowUpIcon className="size-4" aria-hidden="true" /> : sortDirection === "desc" ? <ArrowDownIcon className="size-4" aria-hidden="true" /> : <ChevronsUpDownIcon className="size-4 text-text-secondary" />}
      <span className="sr-only">{sortDirection === "asc" ? "เรียงน้อยไปมาก กดเพื่อกลับด้าน" : sortDirection === "desc" ? "เรียงมากไปน้อย กดเพื่อกลับด้าน" : "กดเพื่อเรียง"}</span>
    </button>
  </TableHead>;
}
