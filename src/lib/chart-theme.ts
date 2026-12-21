// Chart color system: the single place every chart gets its colors and
// shared styling from. Each value is a CSS variable, which SVG presentation
// attributes and inline styles both resolve, so charts follow the light,
// dark, and system themes without re-rendering. The values are design-system
// tokens (@pongpakbn/tokens), so the palette is owned there.

import type { BudgetStatus } from "@/lib/finance-calc";

/** Income series: the chart accent, calm in both themes. */
export const CHART_INCOME = "var(--wds-color-chart-categorical-1)";
/** Expense series: categorical-3 (amber), warm and distinguishable from the income blue without neon red. */
export const CHART_EXPENSE = "var(--wds-color-chart-categorical-3)";
/** Single-series accent for line/area charts. */
export const CHART_ACCENT = "var(--wds-color-chart-categorical-1)";

/** Normal-state fill of every progress/meter bar (Progress, UsageMeter, budget and category bars): the action primary, so they all match. */
export const CHART_METER = "var(--wds-color-action-primary-default)";

/** Categorical series palette (six distinguishable hues), in order. */
export const CHART_CATEGORICAL = [
  "var(--wds-color-chart-categorical-1)",
  "var(--wds-color-chart-categorical-2)",
  "var(--wds-color-chart-categorical-3)",
  "var(--wds-color-chart-categorical-4)",
  "var(--wds-color-chart-categorical-5)",
  "var(--wds-color-chart-categorical-6)",
] as const;

/** Budget usage bars: status colors, always paired with a visible label. */
// "ok" uses the same primary as Progress/UsageMeter; warning and over keep their semantic feedback colours.
export const CHART_BUDGET_STATUS: Record<BudgetStatus, string> = {
  ok: CHART_METER,
  warning: "var(--wds-color-feedback-warning-icon)",
  over: "var(--wds-color-feedback-danger-icon)",
};

/** Recessive grid lines: axis neutral at low opacity so lines stay visible on dark cards without dominating light ones. */
export const CHART_GRID = "var(--wds-color-chart-grid)";
/** Gridline stroke for CartesianGrid: readable in both light and dark themes when paired with strokeOpacity. */
export const CHART_GRID_STROKE = "var(--wds-color-chart-axis)";
/** Axis tick ink: chart-label meets WCAG AA on both light (#ffffff) and dark (#18181b) cards. */
export const CHART_AXIS_INK = "var(--wds-color-chart-label)";
/** Line/area hover cursor: clear vertical guide in both light and dark themes. */
export const CHART_CURSOR = "var(--wds-color-chart-axis)";
/** Bar hover cursor: soft translucent interactive hover tint with no harsh border. */
export const CHART_BAR_CURSOR = "var(--wds-color-interactive-hover)";
/** Budget track fill: the same borderless background-subtle track as Progress/UsageMeter. */
export const CHART_TRACK = "var(--wds-color-background-subtle)";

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
