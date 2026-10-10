// Chart color system: the single place every chart gets its colors and
// shared styling from. Each value is a CSS variable, which SVG presentation
// attributes and inline styles both resolve, so charts follow the light,
// dark, and system themes without re-rendering. src/styles/tokens.test.ts
// resolves every one in both modes and checks it against the card.

import type { BudgetStatus } from "@/lib/finance-calc";

/** Income series. */
export const CHART_INCOME = "var(--bg-success-strong-default)";
/** Expense series, the same coral the LINE bot uses for amounts. */
export const CHART_EXPENSE = "var(--bg-danger-strong-default)";
/** Single-series accent for line/area charts. */
export const CHART_ACCENT = "var(--primary)";

/**
 * Categorical palette for identity data (donut slices, multi-series).
 * Fixed order: assign in this order, never re-sorted by value. Values and
 * their validation live in globals.css (--chart-1..6).
 */
export const CHART_CATEGORICAL = [
  "var(--chart-1)", // indigo
  "var(--chart-2)", // orange
  "var(--chart-3)", // sky
  "var(--chart-4)", // gold
  "var(--chart-5)", // teal
  "var(--chart-6)", // raspberry
] as const;

/** Budget usage bars: status colors, always paired with a visible label. */
export const CHART_BUDGET_STATUS: Record<BudgetStatus, string> = {
  ok: "var(--bg-success-strong-default)",
  warning: "var(--bg-warning-strong-default)",
  over: "var(--bg-danger-strong-default)",
};

/** Recessive grid lines. */
export const CHART_GRID = "var(--border)";
/** Axis tick ink. */
export const CHART_AXIS_INK = "var(--muted-foreground)";
/** Bar hover cursor + budget track fill. */
export const CHART_TRACK = "var(--muted)";
/** Surface color used for the 2px gap ring between donut slices. */
export const CHART_SURFACE = "var(--card)";

/** Shared tooltip shell, styled like a popover. */
export const CHART_TOOLTIP_STYLE = {
  backgroundColor: "var(--popover)",
  color: "var(--popover-foreground)",
  border: `1px solid ${CHART_GRID}`,
  borderRadius: 12,
  boxShadow: "0 6px 16px color-mix(in srgb, var(--neutral-900) 8%, transparent)",
  fontSize: 12,
  padding: "8px 12px",
} as const;

/** Tooltip label (x value) styling: title ink. */
export const CHART_TOOLTIP_LABEL = {
  color: "var(--popover-foreground)",
  fontWeight: 700,
  marginBottom: 4,
} as const;

/** Tooltip rows: text ink, since a series color as text misses 4.5:1 on the dark popover. */
export const CHART_TOOLTIP_ITEM = {
  color: "var(--popover-foreground)",
} as const;

/** Compact axis tick, e.g. 45000 -> "45K". */
export function formatAxisTick(value: number): string {
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}
