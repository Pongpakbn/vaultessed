"use client";

import { TableHead } from "@/components/ui/table";

type Props = {
  label: string;
  /** null: not the sorted column. */
  sortDirection: "asc" | "desc" | null;
  onSort: () => void;
  align?: "left" | "right";
};

/** A table header cell that sorts when pressed. The design system's TableHead draws the icons, aria-sort and the button. */
export function ColumnHeader({ label, sortDirection, onSort, align = "left" }: Props) {
  return (
    <TableHead sortDirection={sortDirection ?? "none"} onSort={onSort} className={align === "right" ? "text-end" : undefined}>
      {label}
    </TableHead>
  );
}
