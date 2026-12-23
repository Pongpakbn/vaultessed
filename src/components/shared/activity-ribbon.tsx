"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import styles from "./activity-ribbon.module.css";

export type ActivityPoint = {
  /** ISO date (YYYY-MM-DD) or short label */
  date: string;
  label: string;
  value: number;
};

export type ActivityRibbonProps = {
  data: readonly ActivityPoint[];
  /** Accessible chart name, e.g. "30-day cash flow trend" */
  label: string;
  /** Value formatter (default: formatCurrency) */
  formatValue?: (value: number) => string;
  /** Tone of the line & area tint */
  tone?: "brand" | "positive" | "negative";
  /** Called when user scrubs to a point (null on pointer leave) */
  onScrub?: (point: ActivityPoint | null, delta: number | null) => void;
  className?: string;
};

const WIDTH = 100;
const HEIGHT = 40;
/** Room above and below the line, so the stroke and the dot are never cut off. */
const PAD = 4;

/** Index of the point nearest to a pointer at `ratio` (0 = left edge, 1 = right edge) of a ribbon of `count` points. */
export function nearestIndex(ratio: number, count: number): number {
  if (count <= 1) return 0;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  return Math.round(clamped * (count - 1));
}

/** Change from the point before, or null on the first point (nothing to compare with). Whole satang, so no float dust. */
export function deltaAt(values: readonly number[], index: number): number | null {
  if (index <= 0 || index >= values.length) return null;
  return (Math.round(values[index] * 100) - Math.round(values[index - 1] * 100)) / 100;
}

/** "+฿1,200.00" / "−฿450.00" / "฿0.00": the sign always shows, so colour is never the only signal. */
export function formatDelta(delta: number, formatValue: (value: number) => string = formatCurrency): string {
  const text = formatValue(Math.abs(delta));
  return delta > 0 ? `+${text}` : delta < 0 ? `−${text}` : text;
}

/** One step of keyboard scrubbing: arrows move a point, Home/End jump to the ends. Null for any other key. */
export function stepIndex(key: string, index: number, count: number): number | null {
  const last = Math.max(0, count - 1);
  if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(0, index - 1);
  if (key === "ArrowRight" || key === "ArrowUp") return Math.min(last, index + 1);
  if (key === "Home") return 0;
  if (key === "End") return last;
  return null;
}

/** Positions (in percent of the box) of every point, plus the SVG paths of the line and the area under it. */
export function ribbonGeometry(values: readonly number[]) {
  const n = values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const points = values.map((value, i) => ({
    x: n > 1 ? (i / (n - 1)) * WIDTH : WIDTH / 2,
    // A flat series sits on the middle line instead of dividing by zero.
    y: span === 0 ? HEIGHT / 2 : PAD + (1 - (value - min) / span) * (HEIGHT - PAD * 2),
  }));
  const fmt = (v: number) => Number(v.toFixed(2));
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${fmt(p.x)} ${fmt(p.y)}`).join(" ");
  const area = points.length ? `${line} L${fmt(points[points.length - 1].x)} ${HEIGHT} L${fmt(points[0].x)} ${HEIGHT} Z` : "";
  return { points, line, area };
}

/** A scrubbable sparkline: drag, hover or use the arrow keys to read any day's amount and its change from the day before. */
export function ActivityRibbon({ data, label, formatValue = formatCurrency, tone = "brand", onScrub, className }: ActivityRibbonProps) {
  const gradientId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [scrubbed, setScrubbed] = useState<number | null>(null);
  const count = data.length;
  if (count === 0) return null;

  const values = data.map(point => point.value);
  const { points, line, area } = ribbonGeometry(values);
  // At rest the ribbon reads out its latest point, as the chart's headline.
  const index = Math.min(scrubbed ?? count - 1, count - 1);
  const point = data[index];
  const delta = deltaAt(values, index);
  const dot = points[index];

  const scrubTo = (next: number | null) => {
    setScrubbed(next);
    onScrub?.(next === null ? null : data[next], next === null ? null : deltaAt(values, next));
  };
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    scrubTo(nearestIndex((event.clientX - rect.left) / rect.width, count));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = stepIndex(event.key, index, count);
    if (next === null) return;
    event.preventDefault();
    scrubTo(next);
  };

  return <div data-tone={tone} className={cn(styles.ribbon, "space-y-2", className)}>
    <div aria-live="polite" className="flex items-baseline justify-between gap-3 tabular-nums">
      <span className="truncate text-caption text-text-secondary">{point.label}</span>
      <span className="flex shrink-0 items-baseline gap-2">
        <span className="text-label-sm font-semibold text-text-primary">{formatValue(point.value)}</span>
        {delta !== null ? <span className={cn("text-caption", delta > 0 ? "text-feedback-success-foreground" : delta < 0 ? "text-feedback-danger-foreground" : "text-text-secondary")}>{formatDelta(delta, formatValue)}</span> : null}
      </span>
    </div>
    <div ref={box} role="slider" tabIndex={0} aria-roledescription="interactive chart" aria-label={label} aria-valuemin={0} aria-valuemax={count - 1} aria-valuenow={index}
      aria-valuetext={`${point.label}: ${formatValue(point.value)}${delta !== null ? `, ${formatDelta(delta, formatValue)} from the one before` : ""}`}
      className={cn(styles.plot, "wds-focus-ring")} data-scrubbing={scrubbed === null ? undefined : ""}
      onPointerDown={event => { event.currentTarget.setPointerCapture?.(event.pointerId); fromPointer(event); }}
      onPointerMove={fromPointer} onPointerLeave={() => scrubTo(null)} onPointerCancel={() => scrubTo(null)}
      onKeyDown={onKeyDown} onBlur={() => scrubTo(null)}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" focusable="false" className={styles.svg}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={styles.stop} stopOpacity={0.22} />
            <stop offset="1" className={styles.stop} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} className={styles.line} />
        {scrubbed !== null ? <line x1={dot.x} x2={dot.x} y1={0} y2={HEIGHT} className={styles.crosshair} strokeDasharray="3 3" /> : null}
      </svg>
      <span aria-hidden="true" className={styles.dot} style={{ left: `${dot.x}%`, top: `${(dot.y / HEIGHT) * 100}%` }} />
    </div>
  </div>;
}
