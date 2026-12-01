// Chart color system: the single place every chart gets its colors and
// shared styling from. Each value is a CSS variable, which SVG presentation
// attributes and inline styles both resolve, so charts follow the light,
// dark, and system themes without re-rendering. The values are design-system
// tokens (@pongpakbn/tokens), so the palette is owned there.

import type { BudgetStatus } from "@/lib/finance-calc";

/** Income series. */
export const CHART_INCOME = "var(--wds-color-feedback-success-solid)";
/** Expense series. */
export const CHART_EXPENSE = "var(--wds-color-feedback-danger-solid)";
/** Single-series accent for line/area charts. */
export const CHART_ACCENT = "var(--wds-color-action-primary-default)";

/**
 * Categorical palette for identity data (donut slices, multi-series).
 * Fixed order: assign in this order, never re-sorted by value. Values and
 * their validation live in the design system (chart-categorical-1..6).
 */
export const CHART_CATEGORICAL = [
  "var(--wds-color-chart-categorical-1)",
  "var(--wds-color-chart-categorical-2)",
  "var(--wds-color-chart-categorical-3)",
  "var(--wds-color-chart-categorical-4)",
  "var(--wds-color-chart-categorical-5)",
  "var(--wds-color-chart-categorical-6)",
] as const;

/** Budget usage bars: status colors, always paired with a visible label. */
// The same tokens as the design system's UsageMeter (the budget cards), so a category reads the same colour on
// the budgets page and in this chart.
export const CHART_BUDGET_STATUS: Record<BudgetStatus, string> = {
  ok: "var(--wds-color-feedback-success-icon)",
  warning: "var(--wds-color-feedback-warning-icon)",
  over: "var(--wds-color-feedback-danger-icon)",
};

/** Recessive grid lines. */
export const CHART_GRID = "var(--wds-color-chart-grid)";
/** Axis tick ink. */
export const CHART_AXIS_INK = "var(--wds-color-chart-axis)";
/** Bar hover cursor + budget track fill. */
export const CHART_TRACK = "var(--wds-color-background-subtle)";
/** Surface color used for the 2px gap ring between donut slices. */
export const CHART_SURFACE = "var(--wds-color-surface-card)";

/** Shared tooltip shell, styled like a popover. */
export const CHART_TOOLTIP_STYLE = {
  backgroundColor: "var(--wds-color-surface-overlay)",
  color: "var(--wds-color-text-primary)",
  border: `1px solid ${CHART_GRID}`,
  borderRadius: 12,
  boxShadow: "var(--wds-elevation-overlay)",
  fontSize: 12,
  padding: "8px 12px",
} as const;

/** Tooltip label (x value) styling: title ink. */
export const CHART_TOOLTIP_LABEL = {
  color: "var(--wds-color-text-primary)",
  fontWeight: 700,
  marginBottom: 4,
} as const;

/** Tooltip rows: text ink, since a series color as text misses 4.5:1 on the dark popover. */
export const CHART_TOOLTIP_ITEM = {
  color: "var(--wds-color-text-primary)",
} as const;

/** Compact axis tick, e.g. 45000 -> "45K". */
export function formatAxisTick(value: number): string {
  // One decimal when needed (2.5K), so evenly spaced ticks keep even labels (was 10K, 8K, 5K, 3K for 2.5K steps).
  if (Math.abs(value) >= 1_000) return `${Number((value / 1_000).toFixed(1))}K`;
  return String(value);
}
