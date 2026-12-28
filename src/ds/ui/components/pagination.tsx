'use client';
// Pagination — contract: docs/architecture/05 §Table. Previous/next paging with a "page x of y"
// readout for lists the product pages itself (server-side or its own state). For client-side paging
// of a DataTable use its `pageSize` prop. Optional summary text (e.g. "1–20 of 134") and a
// rows-per-page select sit on the start side. Renders nothing when there is only one page and no
// page-size choice to offer.
import type { ReactNode } from 'react';
import { ArrowLeftIcon, ArrowRightIcon } from '@/ds/icons';
import { cn } from '../lib/cn';
import { format, useWdsI18n } from '../i18n/provider';
import { Button } from './button';
import { Select } from './select';

export interface PaginationProps {
  /** Current page, 1-based. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Start-side text, e.g. the visible range. Announced politely when it changes. */
  summary?: ReactNode;
  /** Rows-per-page choices. The select shows only when this and onPageSizeChange are given. */
  pageSizeOptions?: number[];
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
  /** Accessible name of the navigation landmark (default: localized "Pagination"). */
  'aria-label'?: string;
  className?: string;
}

export function Pagination({ page, pageCount, onPageChange, summary, pageSizeOptions, pageSize, onPageSizeChange, className, ...aria }: PaginationProps) {
  const { t } = useWdsI18n();
  const sizeSelect = Boolean(pageSizeOptions?.length && onPageSizeChange);
  if (pageCount <= 1 && !sizeSelect) return null;

  return (
    <nav
      data-slot="pagination"
      aria-label={aria['aria-label'] ?? t.pagination}
      className={cn('flex flex-col gap-stack-sm sm:flex-row sm:items-center sm:justify-between', className)}
    >
      {summary != null && <p aria-live="polite" className="text-body-sm text-text-secondary tabular-nums">{summary}</p>}
      <div className={cn('flex items-center justify-between gap-inline-md sm:justify-end', summary == null && 'sm:ms-auto')}>
        {sizeSelect && (
          <div className="flex items-center gap-inline-sm">
            <span aria-hidden="true" className="text-body-sm text-text-secondary">{t.rowsPerPage}</span>
            <Select
              size="sm"
              aria-label={t.rowsPerPage}
              className="w-auto min-w-control-lg"
              value={pageSize === undefined ? undefined : String(pageSize)}
              onValueChange={(v) => onPageSizeChange!(Number(v))}
              options={pageSizeOptions!.map((n) => ({ value: String(n), label: String(n) }))}
            />
          </div>
        )}
        <div className="flex items-center gap-inline-xs">
          <Button variant="secondary" size="sm" aria-label={t.previousPage} disabled={page <= 1} onClick={() => onPageChange(Math.max(1, page - 1))}><ArrowLeftIcon size="sm" /></Button>
          <span aria-live={summary == null ? 'polite' : undefined} className="px-inline-xs text-body-sm text-text-secondary tabular-nums">{format(t.pageOf, { page, total: pageCount })}</span>
          <Button variant="secondary" size="sm" aria-label={t.nextPage} disabled={page >= pageCount} onClick={() => onPageChange(Math.min(pageCount, page + 1))}><ArrowRightIcon size="sm" /></Button>
        </div>
      </div>
    </nav>
  );
}
