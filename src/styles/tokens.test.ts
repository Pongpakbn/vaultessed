import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ALIASES, RAMPS } from "@/components/design-system/registry";
import {
  CHART_ACCENT,
  CHART_AXIS_INK,
  CHART_BUDGET_STATUS,
  CHART_CATEGORICAL,
  CHART_EXPENSE,
  CHART_GRID,
  CHART_INCOME,
  CHART_SURFACE,
  CHART_TOOLTIP_ITEM,
  CHART_TOOLTIP_LABEL,
  CHART_TOOLTIP_STYLE,
  CHART_TRACK,
} from "@/lib/chart-theme";

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, "..", file), "utf8");

type Mode = "light" | "dark";
const MODES: Mode[] = ["light", "dark"];

/** Bodies of every top-level `:root { ... }` rule, nested blocks included. */
function rootBodies(css: string): string[] {
  const bodies: string[] = [];
  for (const match of css.matchAll(/:root\s*\{/g)) {
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    while (depth > 0) {
      if (css[i] === "{") depth++;
      if (css[i] === "}") depth--;
      i++;
    }
    bodies.push(css.slice(start, i - 1));
  }
  return bodies;
}

function declarations(block: string): [string, string][] {
  return [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
    name,
    value.trim(),
  ]);
}

/** Light declarations, plus the `@variant dark` overrides layered on top for dark. */
function rootDeclarations(css: string) {
  const light = new Map<string, string>();
  const dark = new Map<string, string>();
  const darkBlock = /@variant dark\s*\{([^{}]*)\}/g;
  for (const body of rootBodies(css.replace(/\/\*[\s\S]*?\*\//g, ""))) {
    for (const [name, value] of declarations(body.replace(darkBlock, ""))) light.set(name, value);
    for (const [, inner] of body.matchAll(darkBlock)) {
      for (const [name, value] of declarations(inner)) dark.set(name, value);
    }
  }
  return { light, dark: new Map([...light, ...dark]), darkOverrides: dark };
}

const tokenCss = read("styles/tokens/colors.css") + read("app/globals.css");
const vars = rootDeclarations(tokenCss);

function resolve(mode: Mode, name: string): string {
  const value = vars[mode].get(name);
  if (value === undefined) throw new Error(`${name} is not defined in :root`);
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return resolve(mode, ref[1]);
  if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) {
    throw new Error(`${name} is not a hex: ${value}`);
  }
  return value.length === 4
    ? `#${[...value.slice(1)].map((c) => c + c).join("")}`.toLowerCase()
    : value.toLowerCase();
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function rows(pairs: [string, string][], min: number) {
  return MODES.flatMap((mode) =>
    pairs.map(([fg, bg]) => ({
      mode,
      fg,
      bg,
      min,
      ratio: contrast(resolve(mode, fg), resolve(mode, bg)).toFixed(2),
    }))
  );
}

const TEXT_PAIRS: [string, string][] = [
  ["--foreground", "--background"],
  ["--foreground", "--card"],
  ["--popover-foreground", "--popover"],
  ["--muted-foreground", "--card"],
  ["--muted-foreground", "--muted"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--popover"],
  ["--secondary-foreground", "--secondary"],
  ["--primary-foreground", "--bg-brand-strong-default"],
  ["--primary-foreground", "--bg-brand-strong-hover"],
  ["--primary-foreground", "--bg-brand-strong-press"],
  ["--text-brand-link-default", "--card"],
  ["--text-brand-link-default", "--background"],
  ["--text-brand-link-default", "--popover"],
  ["--accent-foreground", "--accent"],
  // Active sidebar item: text-brand-strong on bg-primary-soft.
  ["--text-brand-strong-default", "--bg-brand-weak-default"],
  ["--destructive", "--card"],
  ["--text-success-strong-default", "--bg-success-weak-default"],
  ["--text-warning-strong-default", "--bg-warning-weak-default"],
  ["--text-danger-strong-default", "--bg-danger-weak-default"],
  ["--text-info-strong-default", "--bg-info-weak-default"],
  ["--text-success-strong-default", "--card"],
  ["--text-warning-strong-default", "--card"],
  ["--text-danger-strong-default", "--card"],
  ["--text-info-strong-default", "--card"],
];

const MARK_PAIRS: [string, string][] = [
  // Filled brand controls, selected borders and switch tracks against the card.
  ["--primary", "--card"],
  ["--bg-success-strong-default", "--card"],
  ["--bg-warning-strong-default", "--card"],
  ["--bg-danger-strong-default", "--card"],
  ["--bg-info-strong-default", "--card"],
  // Expense icon tile: text-danger on bg-danger-soft (summary cards).
  ["--bg-danger-strong-default", "--bg-danger-weak-default"],
  ["--ring", "--card"],
  ["--ring", "--background"],
];

describe("token contrast", () => {
  it.each(rows(TEXT_PAIRS, 4.5))("$mode text $fg on $bg is $ratio:1", ({ ratio, min }) => {
    expect(Number(ratio)).toBeGreaterThanOrEqual(min);
  });

  it.each(rows(MARK_PAIRS, 3))("$mode mark $fg on $bg is $ratio:1", ({ ratio, min }) => {
    expect(Number(ratio)).toBeGreaterThanOrEqual(min);
  });

  it("dark declares every semantic alias, so none falls back to its light value", () => {
    const { darkOverrides } = rootDeclarations(read("styles/tokens/colors.css"));
    const missing = Object.values(ALIASES).flat().filter((name) => !darkOverrides.has(name));
    expect(missing).toEqual([]);
  });
});

describe("chart colors", () => {
  const varName = (value: string) => {
    const name = value.match(/^var\((--[\w-]+)\)$/)?.[1];
    if (!name) throw new Error(`chart color is not a single CSS variable: ${value}`);
    return name;
  };

  const SERIES = {
    income: CHART_INCOME,
    expense: CHART_EXPENSE,
    accent: CHART_ACCENT,
    ...Object.fromEntries(CHART_CATEGORICAL.map((value, i) => [`categorical ${i + 1}`, value])),
    ...Object.fromEntries(
      Object.entries(CHART_BUDGET_STATUS).map(([status, value]) => [`budget ${status}`, value])
    ),
  };

  it.each(
    MODES.flatMap((mode) =>
      Object.entries(SERIES).map(([series, value]) => {
        const ratio = contrast(resolve(mode, varName(value)), resolve(mode, varName(CHART_SURFACE)));
        return { mode, series, ratio: ratio.toFixed(2) };
      })
    )
  )("$mode $series mark on the chart surface is $ratio:1", ({ ratio }) => {
    expect(Number(ratio)).toBeGreaterThanOrEqual(3);
  });

  it.each(MODES)("%s axis ink and tooltip text clear 4.5:1", (mode) => {
    const surface = resolve(mode, varName(CHART_SURFACE));
    const tooltip = resolve(mode, varName(CHART_TOOLTIP_STYLE.backgroundColor));
    expect(contrast(resolve(mode, varName(CHART_AXIS_INK)), surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolve(mode, varName(CHART_TOOLTIP_LABEL.color)), tooltip)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolve(mode, varName(CHART_TOOLTIP_ITEM.color)), tooltip)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(MODES)("%s grid and track resolve", (mode) => {
    expect(resolve(mode, varName(CHART_GRID))).toMatch(/^#/);
    expect(resolve(mode, varName(CHART_TRACK))).toMatch(/^#/);
  });

  it("keeps the light categorical palette the dataviz validator was run on", () => {
    expect(CHART_CATEGORICAL.map((value) => resolve("light", varName(value)))).toEqual([
      "#635bff",
      "#c2410c",
      "#0369a1",
      "#a16207",
      "#0f766e",
      "#be185d",
    ]);
  });
});

describe("LINE Flex palette", () => {
  // The LINE Flex palette in messages.ts is the source the ramps were
  // pinned to. brand is the filled-button indigo. Light mode only: chat
  // has no dark theme of ours.
  const flex = read("lib/line/messages.ts");
  const FLEX_TOKENS: Record<string, string> = {
    brand: "--indigo-600",
    emerald: "--green-500",
    emeraldInk: "--green-700",
    coral: "--coral-500",
    coralSoft: "--coral-100",
    coralInk: "--coral-700",
    amber: "--amber-500",
    ink: "--neutral-900",
    slate: "--neutral-500",
    hairline: "--neutral-100",
    pill: "--neutral-50",
  };

  it.each(Object.entries(FLEX_TOKENS))("LINE FLEX.%s = %s", (key, token) => {
    const hex = flex.match(new RegExp(`\\b${key}: "(#[0-9A-Fa-f]{6})"`))?.[1];
    expect(hex?.toLowerCase()).toBe(resolve("light", token));
  });
});

describe("design-system specimen registry", () => {
  it("lists exactly the color tokens in colors.css", () => {
    const declared = [...rootDeclarations(read("styles/tokens/colors.css")).light.keys()];
    const listed = [
      ...RAMPS.flatMap((ramp) => ramp.steps.map((step) => `--${ramp.name}-${step}`)),
      ...Object.values(ALIASES).flat(),
    ];
    expect(listed.sort()).toEqual(declared.sort());
  });
});
