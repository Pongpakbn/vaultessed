import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Contrast of the token pairs the app relies on, checked in both themes of the `default` (ReUI) brand.
// WCAG 2.2: 1.4.3 text 4.5:1, 1.4.11 UI components and state indicators 3:1.

const ROOT = path.resolve(__dirname, "../..");
const css = readFileSync(path.join(ROOT, "node_modules/@pongpakbn/tokens/dist/css/default.css"), "utf8");

function themeTokens(theme: "light" | "dark"): Record<string, string> {
  const header = `[data-brand="default"][data-theme="${theme}"] {`;
  const start = css.indexOf(header);
  if (start < 0) throw new Error(`default.css has no ${theme} block`);
  const block = css.slice(start + header.length, css.indexOf("\n  }", start));
  return Object.fromEntries([...block.matchAll(/--wds-color-([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The adapter picks the SegmentedControl variant; the selected-segment pair depends on it.
const adapter = readFileSync(path.join(ROOT, "src/components/shared/segmented-control.tsx"), "utf8");
const segmentedVariant = /variant="solid"/.test(adapter) ? "solid" : "subtle";

type Pair = { name: string; fg: string; bg: string; min: number };

// The sliding pill sits on a recessed track (see sliding-pill.tsx): border-subtle in light, surface-sunken in dark.
// The pill is borderless, surface-card in light and surface-overlay in dark, so the labels carry the contrast.
const TRACK = { light: "border-subtle", dark: "surface-sunken" } as const;
const PILL = { light: "surface-card", dark: "surface-overlay" } as const;

const PAIRS: Pair[] = [
  { name: "body text on canvas", fg: "text-primary", bg: "background-canvas", min: 4.5 },
  { name: "body text on card", fg: "text-primary", bg: "surface-card", min: 4.5 },
  { name: "secondary text on canvas", fg: "text-secondary", bg: "background-canvas", min: 4.5 },
  { name: "secondary text on card", fg: "text-secondary", bg: "surface-card", min: 4.5 },
  { name: "primary button label", fg: "action-primary-foreground", bg: "action-primary-default", min: 4.5 },
  { name: "secondary button label", fg: "action-secondary-foreground", bg: "action-secondary-default", min: 4.5 },
  { name: "primary button on canvas", fg: "action-primary-default", bg: "background-canvas", min: 3 },
  { name: "primary button on card", fg: "action-primary-default", bg: "surface-card", min: 3 },
  ...(segmentedVariant === "solid"
    ? [
        { name: "selected segment vs its track (solid)", fg: "action-primary-default", bg: "surface-card", min: 3 },
        { name: "selected segment label (solid)", fg: "action-primary-foreground", bg: "action-primary-default", min: 4.5 },
      ]
    : [
        // Borderless pill: the selected label is the strong signal, the unselected one stays readable on the track.
        { name: "selected segment label (subtle)", fg: "text-primary", bg: "@pill", min: 4.5 },
        { name: "unselected segment label (subtle)", fg: "text-secondary", bg: "@track", min: 4.5 },
        { name: "selected label on the track edge (subtle)", fg: "text-primary", bg: "@track", min: 4.5 },
      ]),
];

for (const theme of ["light", "dark"] as const) {
  describe(`${theme} theme contrast`, () => {
    const tokens = themeTokens(theme);
    for (const pair of PAIRS) {
      it(`${pair.name} is at least ${pair.min}:1`, () => {
        const bgName = pair.bg === "@pill" ? PILL[theme] : pair.bg === "@track" ? TRACK[theme] : pair.bg;
        const fg = tokens[pair.fg];
        const bg = tokens[bgName];
        expect(fg, `missing token ${pair.fg}`).toBeDefined();
        expect(bg, `missing token ${bgName}`).toBeDefined();
        expect(Number(ratio(fg, bg).toFixed(2))).toBeGreaterThanOrEqual(pair.min);
      });
    }
  });
}
