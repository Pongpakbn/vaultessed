// Table primitives — contract: docs/architecture/05 §Table. Token-styled semantic <table> parts for
// lists that need their own row/cell markup (row click, per-row state, custom cells, a bespoke mobile
// layout). For sorting, selection, pagination and the built-in phone layout use DataTable instead.
// Server-component safe (no hooks, no directive).
//   - `caption` is required (visible with captionVisible, otherwise visually hidden but still read).
//   - A sortable column: give TableHead `sortDirection` (+ `onSort`); it draws the up/down icon, aria-sort and a real button.
//   - A clickable row is a convenience for pointer users only: also give the row a real control
//     (button or link) that does the same thing, so keyboard and screen-reader users can reach it.
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { TableSortButton, type TableSortDirection } from './table-sort-button';

export type { TableSortDirection };

export interface TableProps extends ComponentProps<'table'> {
  /** Required: names the table for assistive tech. */
  caption: string;
  /** Show the caption visibly (default: visually hidden, still read by screen readers). */
  captionVisible?: boolean;
}

export function Table({ caption, captionVisible = false, className, children, ...props }: TableProps) {
  return (
    <div data-slot="table-container" tabIndex={0} className="wds-focus-ring relative w-full overflow-x-auto">
      <table data-slot="table" className={cn('w-full border-collapse text-start', className)} {...props}>
        <caption className={captionVisible ? 'p-inset-md text-start text-label-lg text-text-primary' : 'sr-only'}>{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('border-b border-(--wds-table-border-strong) bg-(--wds-table-header-background) font-medium', className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" className={className} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      data-slot="table-row"
      className={cn('h-(--wds-table-row-height) border-b transition-colors duration-fast border-(--wds-table-border) hover:bg-(--wds-table-row-hover) aria-selected:bg-(--wds-table-row-selected)', className)}
      {...props}
    />
  );
}

export interface TableHeadProps extends ComponentProps<'th'> {
  /** Marks the column as sortable and shows its state: `none` (sortable, not sorted), `asc` or `desc`. Sets `aria-sort`. */
  sortDirection?: TableSortDirection;
  /** Makes the header a button that asks to sort this column (the parent decides the next direction). Needs `sortDirection`. */
  onSort?: () => void;
}

export function TableHead({ scope = 'col', sortDirection, onSort, className, children, ...props }: TableHeadProps) {
  const ariaSort = sortDirection === 'asc' ? 'ascending' : sortDirection === 'desc' ? 'descending' : sortDirection === 'none' ? 'none' : undefined;
  return (
    <th
      data-slot="table-head"
      scope={scope}
      aria-sort={ariaSort}
      className={cn('px-(--wds-table-cell-padding-inline) py-inset-sm text-start text-label-md font-medium text-(--wds-table-header-foreground)', className)}
      {...props}
    >
      {sortDirection && onSort ? <TableSortButton direction={sortDirection} onSort={onSort}>{children}</TableSortButton> : children}
    </th>
  );
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td
      data-slot="table-cell"
      className={cn('px-(--wds-table-cell-padding-inline) py-(--wds-table-cell-padding-block) text-body-md text-text-primary', className)}
      {...props}
    />
  );
}
