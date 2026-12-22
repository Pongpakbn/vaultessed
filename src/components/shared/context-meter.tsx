"use client";

import { useState } from "react";

import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import styles from "./context-meter.module.css";

export type ContextMeterSegment = {
  id: string;
  label: string;
  value: number;
  tone: "brand" | "success" | "warning" | "danger" | "neutral" | "info";
  hint?: string;
};

export type ContextMeterProps = {
  segments: readonly ContextMeterSegment[];
  /** Accessible label for the meter group */
  label: string;
  /** Optional denominator; defaults to sum of positive segment values */
  total?: number;
  formatValue?: (value: number) => string;
  /** Show interactive legend pills below the bar (default: true) */
  showLegend?: boolean;
  className?: string;
};

const BASIS = 10_000;
const toSatang = (value: number) => Math.round(value * 100);

/**
 * Width of each segment in basis points (1/100 of a percent), worked out on whole satang. The shares are rounded
 * with the largest-remainder method, so they always add up to exactly the filled part of the bar (10,000 when the
 * segments fill the total) and never leak past 100%. Zero and negative segments get 0.
 */
export function segmentShares(values: readonly number[], total?: number): number[] {
  const satang = values.map(value => Math.max(0, toSatang(value)));
  const sum = satang.reduce((a, b) => a + b, 0);
  // A total smaller than the segments would overflow the bar, so the segments themselves become the whole.
  const denominator = Math.max(total === undefined ? sum : toSatang(total), sum);
  if (denominator <= 0 || sum <= 0) return satang.map(() => 0);
  const filled = Math.round((sum * BASIS) / denominator);
  const ideal = satang.map(value => (value * BASIS) / denominator);
  const shares = ideal.map(Math.floor);
  let left = filled - shares.reduce((a, b) => a + b, 0);
  const byRemainder = ideal.map((value, index) => ({ index, rest: value - Math.floor(value) })).filter(item => satang[item.index] > 0).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (let i = 0; left > 0 && byRemainder.length; i = (i + 1) % byRemainder.length, left--) shares[byRemainder[i].index]++;
  return shares;
}

/** "12.3%" from basis points. */
export const formatShare = (basisPoints: number) => `${(basisPoints / 100).toFixed(1)}%`;

/** A stacked horizontal bar. Hovering or focusing a segment (or its legend button) highlights it and names its amount and share. */
export function ContextMeter({ segments, label, total, formatValue = formatCurrency, showLegend = true, className }: ContextMeterProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const shares = segmentShares(segments.map(segment => segment.value), total);
  const active = segments.find(segment => segment.id === activeId) ?? null;
  const activeShare = active ? shares[segments.indexOf(active)] : 0;
  const highlight = (id: string) => ({ onPointerEnter: () => setActiveId(id), onPointerLeave: () => setActiveId(null), onFocus: () => setActiveId(id), onBlur: () => setActiveId(null) });
  const state = (id: string) => (activeId === null ? undefined : activeId === id ? "active" : "dim");

  return <div role="group" aria-label={label} className={cn("space-y-3", className)}>
    <p aria-live="polite" className="min-h-5 truncate text-label-sm tabular-nums text-text-secondary">
      {active
        ? <><span className="text-text-primary">{active.label}</span> · {formatValue(active.value)} ({formatShare(activeShare)}){active.hint ? ` · ${active.hint}` : ""}</>
        : "Point at or tap a section to see details"}
    </p>
    <div className={cn(styles.track, "flex h-3 w-full overflow-hidden rounded-full border border-border-subtle bg-background-subtle dark:border-disabled-border")}>
      {segments.map((segment, index) => shares[index] > 0
        ? <span key={segment.id} data-tone={segment.tone} data-state={state(segment.id)} className={styles.segment} style={{ width: `${shares[index] / 100}%` }} {...highlight(segment.id)} />
        : null)}
    </div>
    {showLegend ? <ul className="flex flex-wrap gap-2">
      {segments.map((segment, index) => <li key={segment.id}>
        <button type="button" data-state={state(segment.id)} aria-label={`${segment.label} ${formatValue(segment.value)} (${formatShare(shares[index])})${segment.hint ? ` · ${segment.hint}` : ""}`}
          className={cn(styles.pill, "inline-flex min-h-8 items-center gap-2 rounded-full px-3 text-caption tabular-nums wds-focus-ring", activeId === segment.id ? "text-text-primary" : "text-text-secondary")} {...highlight(segment.id)}>
          <span aria-hidden="true" data-tone={segment.tone} className={styles.swatch} />
          {segment.label}
        </button>
      </li>)}
    </ul> : null}
  </div>;
}
