// Chart color system: the single place every chart gets its colors and
// shared styling from. Recharts writes colors into SVG attributes, which
// can't read CSS variables, so these are hexes. A value marked
// `= --token` mirrors that token, and src/styles/tokens.test.ts fails when
// the two drift. Do not hardcode these hexes anywhere else.

import type { BudgetStatus } from "@/lib/finance-calc";

/** Income series. */
export const CHART_INCOME = "#0E9F6E"; // = --bg-success-strong-default
/** Expense series, the same coral the LINE bot uses for amounts. */
export const CHART_EXPENSE = "#E0472F"; // = --coral-500
/** Single-series accent for line/area charts. */
export const CHART_ACCENT = "#0E9F6E"; // = --jade-500

/**
 * Categorical palette for identity data (donut slices, multi-series).
 * Fixed order: assign in this order, never re-sorted by value. Every slot
 * also clears the dataviz validator against slot 0, because in a donut the
 * last slice touches the first. Teal and lime were dropped for sitting too
 * close to jade.
 */
export const CHART_CATEGORICAL = [
  "#0E9F6E", // jade, = --jade-500
  "#C2410C", // orange
  "#0369A1", // sky
  "#A16207", // gold
  "#7C3AED", // violet
  "#BE185D", // raspberry
] as const;

/** Budget usage bars: status colors, always paired with a visible label. */
export const CHART_BUDGET_STATUS: Record<BudgetStatus, string> = {
  ok: "#0E9F6E", // = --bg-success-strong-default
  warning: "#D97706", // = --bg-warning-strong-default
  over: "#E0472F", // = --bg-danger-strong-default
};

/** Recessive grid lines. */
export const CHART_GRID = "#E5EEE8"; // = --border
/** Axis tick ink. */
export const CHART_AXIS_INK = "#4F6B5B"; // = --muted-foreground
/** Bar hover cursor + budget track fill. */
export const CHART_TRACK = "#E5EEE8"; // = --muted
/** Surface color used for the 2px gap ring between donut slices. */
export const CHART_SURFACE = "#FFFFFF"; // = --card

/** Shared tooltip shell (white card, soft border, ink-tinted shadow). */
export const CHART_TOOLTIP_STYLE = {
  backgroundColor: CHART_SURFACE,
  border: `1px solid ${CHART_GRID}`,
  borderRadius: 12,
  boxShadow: "0 6px 16px color-mix(in srgb, #14261D 8%, transparent)", // = --neutral-900
  fontSize: 12,
  padding: "8px 12px",
} as const;

/** Tooltip label (x value) styling: title ink. */
export const CHART_TOOLTIP_LABEL = {
  color: "#14261D", // = --foreground
  fontWeight: 700,
  marginBottom: 4,
} as const;

/** Compact axis tick, e.g. 45000 -> "45K". */
export function formatAxisTick(value: number): string {
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}
