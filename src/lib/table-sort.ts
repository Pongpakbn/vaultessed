/** Click-to-sort for the list tables. Rows arrive already ordered by date, and Array.sort is stable, so equal values keep that order. */

export type SortDirection = "asc" | "desc";
export type SortState<Column extends string> = { column: Column; direction: SortDirection };

/** Columns where the biggest or latest value is what you look for first start descending; text starts A to Z. */
const DESCENDING_FIRST = new Set(["date", "amount"]);

/** Pressing the sorted column flips it; pressing another column sorts by it. */
export function nextSort<Column extends string>(current: SortState<Column>, column: Column): SortState<Column> {
  if (current.column === column) return { column, direction: current.direction === "asc" ? "desc" : "asc" };
  return { column, direction: DESCENDING_FIRST.has(column) ? "desc" : "asc" };
}

export function sortRows<Row, Column extends string>(
  rows: Row[],
  sort: SortState<Column>,
  valueOf: Record<Column, (row: Row) => string | number>
): Row[] {
  const read = valueOf[sort.column];
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = read(a);
    const right = read(b);
    const order = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right), "th");
    return order * sign;
  });
}
