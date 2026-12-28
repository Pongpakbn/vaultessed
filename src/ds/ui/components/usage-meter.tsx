'use client';
// UsageMeter — how much of a limit is used (a budget, a quota, a plan). Unlike Progress it can go
// past 100%: the bar stops at full while the text shows the true percentage ("112%"), and the tone
// moves from brand to warning to danger at thresholds. Built on Progress, so it keeps
// role="progressbar" with a localized aria-valuetext; the label names it.
import { cn } from '../lib/cn';
import { useWdsI18n } from '../i18n/provider';
import { Progress, type ProgressTone } from './progress';

export interface UsageMeterProps {
  /** Amount used. Negative values (e.g. net refunds) draw an empty bar. */
  value: number;
  /** The limit. Must be > 0. */
  max: number;
  /** Names the meter, shown above the bar unless labelHidden. */
  label: string;
  labelHidden?: boolean;
  /** Ratio of max where the tone turns warning. Default 0.8. */
  warnAt?: number;
  /** Ratio of max ABOVE which the tone turns danger. Default 1 (over the limit). */
  dangerAbove?: number;
  /** Fix the tone instead of deriving it. */
  tone?: ProgressTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** brand (primary) under warnAt, warning from warnAt up to dangerAbove, danger above it. */
export function usageTone(ratio: number, warnAt = 0.8, dangerAbove = 1): ProgressTone {
  if (ratio > dangerAbove) return 'danger';
  if (ratio >= warnAt) return 'warning';
  return 'brand';
}

export function UsageMeter({ value, max, label, labelHidden = false, warnAt = 0.8, dangerAbove = 1, tone, size = 'md', className }: UsageMeterProps) {
  const { locale } = useWdsI18n();
  const safeMax = max > 0 ? max : 100;
  const ratio = max > 0 ? value / max : 0;
  const pct = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);
  const resolved = tone ?? usageTone(ratio, warnAt, dangerAbove);
  const barValue = max > 0 ? Math.min(Math.max(value, 0), max) : 0;
  return (
    <div data-slot="usage-meter" data-tone={resolved} className={cn('flex flex-col gap-stack-xs', className)}>
      <div className="flex items-baseline justify-between gap-inline-sm">
        {labelHidden ? <span /> : <span aria-hidden="true" className="text-label-md text-text-secondary">{label}</span>}
        {/* The true value, which may pass 100%; the bar itself is clamped and announces pct via aria-valuetext. */}
        <span aria-hidden="true" className="text-label-md text-text-primary tabular-nums">{pct}</span>
      </div>
      <Progress value={barValue} max={safeMax} label={label} valueText={pct} labelHidden tone={resolved} size={size} />
    </div>
  );
}
