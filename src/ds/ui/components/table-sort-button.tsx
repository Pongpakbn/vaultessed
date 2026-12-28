'use client';
// The button inside a sortable TableHead (internal). Kept in its own client file so Table itself stays
// server-component safe: only a header that sorts pulls this in.
import type { ReactNode } from 'react';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from '@/ds/icons';
import { useWdsI18n } from '../i18n/provider';

export type TableSortDirection = 'asc' | 'desc' | 'none';

export function TableSortButton({ direction, onSort, children }: { direction: TableSortDirection; onSort: () => void; children: ReactNode }) {
  const { t } = useWdsI18n();
  const Icon = direction === 'asc' ? ArrowUpIcon : direction === 'desc' ? ArrowDownIcon : ChevronsUpDownIcon;
  return (
    <button type="button" data-slot="table-sort" onClick={onSort} className="wds-focus-ring -mx-inline-xs inline-flex items-center gap-inline-xs rounded-control-sm px-inline-xs text-start hover:text-text-primary">
      {children}{' '}
      <span className="sr-only">{t.sortColumn}</span>
      <Icon size="sm" className={direction === 'none' ? 'text-text-muted' : 'text-text-primary'} />
    </button>
  );
}
