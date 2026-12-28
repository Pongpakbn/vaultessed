'use client';
// Breadcrumb — contract: docs/architecture/05 §Breadcrumb. A <nav> + ordered list of the real pages above the
// current one. The last item is the current page (aria-current="page", not a link); earlier items link when
// they have an `href`. Long labels truncate. Pass `linkAs` (your router's link) for client-side navigation.
import { Fragment } from 'react';
import type { HTMLAttributes } from 'react';
import { ChevronRightIcon } from '@/ds/icons';
import { cn } from '../lib/cn';
import { useWdsI18n } from '../i18n/provider';
import { NavLink, type LinkComponent } from './nav-shared';

export interface BreadcrumbItem {
  label: string;
  /** Where the item goes. Omit for a plain (non-link) ancestor. Ignored on the last item. */
  href?: string;
}

export interface BreadcrumbProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** Pages from the outermost to the current one. The last is the current page. */
  items: readonly BreadcrumbItem[];
  /** Your router's link component, so navigation is client-side. Defaults to <a>. */
  linkAs?: LinkComponent;
  /** Names the landmark (default: "Breadcrumb" in the current language). */
  label?: string;
}

const textBase = 'min-w-0 truncate text-label-md';

export function Breadcrumb({ items, linkAs, label, className, ...props }: BreadcrumbProps) {
  const { t } = useWdsI18n();
  if (items.length === 0) return null;
  const last = items.length - 1;
  return (
    <nav data-slot="breadcrumb" aria-label={label ?? t.breadcrumb} className={cn('min-w-0', className)} {...props}>
      <ol className="m-0 flex min-w-0 list-none items-center gap-inline-xs p-0">
        {items.map((item, i) => (
          <Fragment key={`${i}-${item.label}`}>
            {i > 0 && (
              <li aria-hidden="true" className="flex shrink-0 items-center text-text-muted">
                <ChevronRightIcon size="sm" />
              </li>
            )}
            <li className="flex min-w-0 items-center">
              {i === last ? (
                <span aria-current="page" className={cn(textBase, 'font-medium text-text-primary')}>{item.label}</span>
              ) : item.href !== undefined ? (
                <NavLink as={linkAs} href={item.href} className={cn(textBase, 'wds-focus-ring rounded-control-sm text-text-secondary transition-colors duration-fast hover:text-text-primary')}>
                  {item.label}
                </NavLink>
              ) : (
                <span className={cn(textBase, 'text-text-secondary')}>{item.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
