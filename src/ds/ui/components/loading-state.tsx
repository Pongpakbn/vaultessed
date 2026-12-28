'use client';
// LoadingState — contract: docs/architecture/05 §LoadingState. Region or page loading when the layout
// is unknown. Shows nothing for fast loads (delayMs), announces once via role="status", and after
// stillLoadingMs switches to a "still loading" message so users know it hasn't stalled.
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useWdsI18n } from '../i18n/provider';
import { Spinner } from './spinner';

export interface LoadingStateProps {
  /** Default from DS strings: "กำลังโหลด…" / "Loading…". */
  label?: string;
  /** Show nothing until this many ms have passed (default 300). */
  delayMs?: number;
  /** Switch to the "still loading" message after this many ms (default 10000). */
  stillLoadingMs?: number;
  /** Skeleton layout to show instead of the spinner (the label stays, visually hidden). */
  children?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Custom decorative loading visual. The status label remains the accessible announcement. */
  indicator?: ReactNode;
  /** Center in the viewport (page-level). */
  fullPage?: boolean;
  className?: string;
}

export function LoadingState({ label, delayMs = 300, stillLoadingMs = 10000, children, size = 'md', indicator, fullPage = false, className }: LoadingStateProps) {
  const { t } = useWdsI18n();
  const [visible, setVisible] = useState(delayMs <= 0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const show = setTimeout(() => setVisible(true), delayMs);
    const still = setTimeout(() => setSlow(true), stillLoadingMs);
    return () => { clearTimeout(show); clearTimeout(still); };
  }, [delayMs, stillLoadingMs]);

  const text = slow ? t.stillLoading : (label ?? t.loading);
  const spinner = { sm: 'size-icon-md', md: 'size-icon-lg', lg: 'size-control-md' }[size];
  const indicatorWidth = { sm: 'w-[6rem]', md: 'w-[8rem]', lg: 'w-[10rem]' }[size];

  return (
    <div
      data-slot="loading-state"
      aria-busy="true"
      className={cn(fullPage ? 'flex min-h-dvh items-center justify-center' : 'flex w-full', className)}
    >
      {/* The live region exists from the start (empty), so the later text is reliably announced. */}
      <div role="status" aria-live="polite" className={cn(children ? 'sr-only' : 'mx-auto flex flex-col items-center gap-stack-sm py-inset-lg text-center', !visible && 'sr-only')}>
        {visible && (
          <>
            {!children && (indicator
              ? <div data-slot="loading-indicator" aria-hidden="true" className={cn('shrink-0', indicatorWidth)}>{indicator}</div>
              : <Spinner className={cn('text-action-primary-default', spinner)} />)}
            <span className={cn('text-body-sm text-text-secondary', children ? 'sr-only' : undefined)}>{text}</span>
          </>
        )}
      </div>
      {visible && children && <div className="w-full">{children}</div>}
    </div>
  );
}
