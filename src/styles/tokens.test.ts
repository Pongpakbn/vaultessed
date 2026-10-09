import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ALIASES, RAMPS } from "@/components/design-system/registry";

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, "..", file), "utf8");

function rootDeclarations(css: string): Map<string, string> {
  const vars = new Map<string, string>();
  const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const block of uncommented.matchAll(/:root\s*\{([^}]*)\}/g)) {
    for (const [, name, value] of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      vars.set(name, value.trim());
    }
  }
  return vars;
}

const vars = rootDeclarations(
  read("styles/tokens/colors.css") + read("app/globals.css")
);

function resolve(name: string): string {
  const value = vars.get(name);
  if (value === undefined) throw new Error(`${name} is not defined in :root`);
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return resolve(ref[1]);
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${name} is not a hex: ${value}`);
  return value.toLowerCase();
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
  return pairs.map(([fg, bg]) => ({
    fg,
    bg,
    min,
    ratio: contrast(resolve(fg), resolve(bg)).toFixed(2),
  }));
}

const TEXT_PAIRS: [string, string][] = [
  ["--foreground", "--background"],
  ["--foreground", "--card"],
  ["--muted-foreground", "--card"],
  ["--muted-foreground", "--muted"],
  ["--muted-foreground", "--background"],
  ["--secondary-foreground", "--secondary"],
  ["--primary-foreground", "--bg-brand-strong-default"],
  ["--primary-foreground", "--bg-brand-strong-hover"],
  ["--primary-foreground", "--bg-brand-strong-press"],
  ["--primary", "--card"],
  ["--accent-foreground", "--accent"],
  ["--destructive", "--card"],
  ["--text-success-strong-default", "--bg-success-weak-default"],
  ["--text-warning-strong-default", "--bg-warning-weak-default"],
  ["--text-danger-strong-default", "--bg-danger-weak-default"],
  ["--text-info-strong-default", "--bg-info-weak-default"],
  ["--text-success-strong-default", "--card"],
  ["--text-danger-strong-default", "--card"],
];

const MARK_PAIRS: [string, string][] = [
  ["--bg-success-strong-default", "--card"],
  ["--bg-warning-strong-default", "--card"],
  ["--bg-danger-strong-default", "--card"],
  ["--bg-info-strong-default", "--card"],
  ["--ring", "--card"],
];

describe("token contrast", () => {
  it.each(rows(TEXT_PAIRS, 4.5))("text $fg on $bg is $ratio:1", ({ ratio, min }) => {
    expect(Number(ratio)).toBeGreaterThanOrEqual(min);
  });

  it.each(rows(MARK_PAIRS, 3))("mark $fg on $bg is $ratio:1", ({ ratio, min }) => {
    expect(Number(ratio)).toBeGreaterThanOrEqual(min);
  });
});

describe("hexes that mirror a token", () => {
  const mirrors = (file: string) =>
    read(file)
      .split("\n")
      .flatMap((line) => {
        const m = line.match(/#([0-9a-fA-F]{6})\b.*= (--[\w-]+)/);
        return m ? [{ file, hex: `#${m[1].toLowerCase()}`, token: m[2] }] : [];
      });

  const chart = mirrors("lib/chart-theme.ts");

  it("finds the chart-theme mirrors", () => {
    expect(chart.length).toBeGreaterThanOrEqual(10);
  });

  it.each(chart)("chart $hex = $token", ({ hex, token }) => {
    expect(hex).toBe(resolve(token));
  });

  // The LINE Flex palette in messages.ts is the source the ramps were
  // pinned to. brand is the filled-button indigo.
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
    expect(hex?.toLowerCase()).toBe(resolve(token));
  });
});

describe("design-system specimen registry", () => {
  it("lists exactly the color tokens in colors.css", () => {
    const declared = [...rootDeclarations(read("styles/tokens/colors.css")).keys()];
    const listed = [
      ...RAMPS.flatMap((ramp) => ramp.steps.map((step) => `--${ramp.name}-${step}`)),
      ...Object.values(ALIASES).flat(),
    ];
    expect(listed.sort()).toEqual(declared.sort());
  });
});
