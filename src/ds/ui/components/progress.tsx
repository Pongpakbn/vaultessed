'use client';
// Progress — contract: docs/architecture/05 §Progress. Completion of a known (determinate) or unknown
// (indeterminate, value omitted) process. Radix Progress: role="progressbar", aria-valuenow/min/max,
// localized aria-valuetext ("45%"). Indeterminate slides only under motion-safe.
import { useId } from 'react';
import { Progress as P } from 'radix-ui';
import { cn } from '../lib/cn';
import { useWdsI18n } from '../i18n/provider';

export type ProgressTone = 'brand' | 'success' | 'warning' | 'danger' | 'info';

// Fills use action.primary / feedback.*.icon: those are contrast-gated (≥3:1) against surfaces.
const fill: Record<ProgressTone, string> = {
  brand: 'bg-action-primary-default',
  success: 'bg-feedback-success-icon',
  warning: 'bg-feedback-warning-icon',
  danger: 'bg-feedback-danger-icon',
  info: 'bg-feedback-info-icon',
};
const stroke: Record<ProgressTone, string> = {
  brand: 'text-action-primary-default',
  success: 'text-feedback-success-icon',
  warning: 'text-feedback-warning-icon',
  danger: 'text-feedback-danger-icon',
  info: 'text-feedback-info-icon',
};

export interface ProgressProps {
  /** 0–max. Omit for indeterminate. */
  value?: number;
  max?: number;
  /** Required: names the progressbar. */
  label: string;
  labelHidden?: boolean;
  /** Show the percentage next to the label (linear) or inside (circular md/lg). */
  showValue?: boolean;
  /** Override the screen-reader aria-valuetext (e.g. UsageMeter reporting >100% while the bar is clamped). */
  valueText?: string;
  tone?: ProgressTone;
  variant?: 'linear' | 'circular';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Progress({ value, max = 100, label, labelHidden = false, showValue = false, valueText, tone = 'brand', variant = 'linear', size = 'md', className }: ProgressProps) {
  const { locale } = useWdsI18n();
  const id = useId();
  const indeterminate = value === undefined;
  const safeMax = max > 0 ? max : 100;
  const safeValue = indeterminate ? null : Math.min(Math.max(value, 0), safeMax);
  const ratio = indeterminate ? 0 : Math.min(Math.max(safeValue! / safeMax, 0), 1);
  const pct = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);

  const root = (children: React.ReactNode, cls: string) => (
    <P.Root
      value={safeValue}
      max={safeMax}
      getValueLabel={() => valueText ?? pct}
      aria-labelledby={labelHidden ? undefined : `${id}-label`}
      aria-label={labelHidden ? label : undefined}
      data-slot="progress"
      data-tone={tone}
      className={cls}
    >
      {children}
    </P.Root>
  );

  if (variant === 'circular') {
    const px = { sm: 'size-icon-lg', md: 'size-control-md', lg: 'size-control-lg' }[size];
    const r = 9;
    const c = 2 * Math.PI * r;
    return (
      <div className={cn('inline-flex items-center gap-inline-sm', className)}>
        {root(
          <>
            <svg viewBox="0 0 24 24" className={cn('-rotate-90', px, indeterminate && 'motion-safe:wds-anim-spin')} aria-hidden="true">
              <circle cx="12" cy="12" r={r} fill="none" strokeWidth="3" className="stroke-background-subtle" />
              <circle
                cx="12" cy="12" r={r} fill="none" strokeWidth="3" strokeLinecap="round"
                stroke="currentColor"
                className={cn(stroke[tone], 'transition-[stroke-dashoffset] duration-moderate')}
                strokeDasharray={c}
                strokeDashoffset={indeterminate ? c * 0.7 : c * (1 - ratio)}
              />
            </svg>
            {showValue && !indeterminate && size !== 'sm' && (
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-label-sm tabular-nums">{pct}</span>
            )}
          </>,
          'relative inline-flex',
        )}
        {!labelHidden && <span id={`${id}-label`} className="text-label-md text-text-primary">{label}</span>}
      </div>
    );
  }

  const h = { sm: 'h-(--wds-space-inline-xs)', md: 'h-(--wds-space-inline-sm)', lg: 'h-(--wds-space-inline-md)' }[size];
  return (
    <div className={cn('flex flex-col gap-stack-xs', className)}>
      {(!labelHidden || showValue) && (
        <div className="flex items-baseline justify-between gap-inline-sm">
          {!labelHidden ? <span id={`${id}-label`} className="text-label-md text-text-primary">{label}</span> : <span />}
          {showValue && !indeterminate && <span aria-hidden="true" className="text-label-md text-text-secondary tabular-nums">{pct}</span>}
        </div>
      )}
      {root(
        <P.Indicator
          className={cn(
            'h-full rounded-pill transition-[width] duration-moderate ease-standard',
            fill[tone],
            indeterminate && 'w-2/5 motion-safe:wds-anim-indeterminate motion-reduce:w-full motion-reduce:opacity-40',
          )}
          style={indeterminate ? undefined : { width: `${ratio * 100}%` }}
        />,
        cn('relative w-full overflow-hidden rounded-pill bg-background-subtle', h),
      )}
    </div>
  );
}
