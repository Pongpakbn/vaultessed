// Chart color system — the single place every chart gets its colors and
// shared styling from. Values mirror the design tokens in
// src/styles/tokens.css (noted inline); the categorical order is validated
// for CVD separation and contrast with the dataviz palette validator.
// Do not hardcode these hexes anywhere else.

import type { BudgetStatus } from "@/lib/finance-calc";

/** Income series — = --success. */
export const CHART_INCOME = "#16A34A";
/** Expense series — = --brand-primary (spec: primary or danger). */
export const CHART_EXPENSE = "#635BFF";
/** Single-series accent for line/area charts — = --brand-primary. */
export const CHART_ACCENT = "#635BFF";

/**
 * Categorical palette for identity data (donut slices, multi-series).
 * Fixed order — assign in this order, never cycled or re-sorted by value.
 * Slots 5–6 (sky/pink) sit in the validator's 6–8 CVD band, which is legal
 * only because charts pair them with a 2px surface gap and text labels.
 */
export const CHART_CATEGORICAL = [
  "#635BFF", // indigo (brand)
  "#C2410C", // orange
  "#0D9488", // teal
  "#7C3AED", // violet
  "#0369A1", // sky
  "#DB2777", // pink
  "#4D7C0F", // lime
] as const;

/** Budget usage bars — status colors; always paired with a visible label. */
export const CHART_BUDGET_STATUS: Record<BudgetStatus, string> = {
  ok: "#16A34A", // = --success
  warning: "#D97706", // = --warning
  over: "#DC2626", // = --danger
};

/** Recessive grid lines — = --neutral-border. */
export const CHART_GRID = "#E2E8F0";
/** Axis tick ink — = --neutral-text-muted. */
export const CHART_AXIS_INK = "#64748B";
/** Bar hover cursor + budget track fill — = --neutral-muted. */
export const CHART_TRACK = "#F1F5F9";
/** Surface color used for the 2px gap ring between donut slices. */
export const CHART_SURFACE = "#FFFFFF"; // = --neutral-surface

/** Shared tooltip shell (white card, soft border). */
export const CHART_TOOLTIP_STYLE = {
  backgroundColor: CHART_SURFACE,
  border: `1px solid ${CHART_GRID}`,
  borderRadius: 12,
  boxShadow: "0 4px 12px rgb(0 55 112 / 0.08)",
  fontSize: 12,
  padding: "8px 12px",
} as const;

/** Tooltip label (x value) styling — title ink. */
export const CHART_TOOLTIP_LABEL = {
  color: "#0F172A", // = --neutral-text
  fontWeight: 600,
  marginBottom: 4,
} as const;

/** Compact axis tick, e.g. 45000 -> "45K". */
export function formatAxisTick(value: number): string {
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}
