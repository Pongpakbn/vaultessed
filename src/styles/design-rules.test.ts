import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "..");
const EXEMPT: string[] = [];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (EXEMPT.some((exempt) => full.includes(exempt))) return [];
    if (entry.isDirectory()) return sources(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

const files = [...sources(path.join(SRC, "components")), ...sources(path.join(SRC, "app"))];

const RULES: { name: string; pattern: RegExp }[] = [
  { name: "hex color (use a token)", pattern: /#[0-9a-f]{6}\b/i },
  {
    name: "raw Tailwind palette color (use a semantic utility)",
    pattern:
      /\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration)-(?:white|black|slate|gray|zinc|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)\b/,
  },
  { name: "arbitrary font size (use the type ramp)", pattern: /\btext-\[\d/ },
  { name: "heading size outside the ramp (use text-h1..h6)", pattern: /\btext-(?:lg|xl|[2-9]xl)\b/ },
  { name: "faded disabled state (use bg-disabled / text-disabled-foreground)", pattern: /disabled[^\s"'`]*:opacity-\d/ },
  { name: "native date input (use DatePicker)", pattern: /type=["']date["']/ },
];

describe("controls keep the design system's radius", () => {
  // Button, Input, Textarea and Select come from @pongpakbn/ui (src/components/ui adapters),
  // so their radius is the token's; call sites must not override it.
  it("no call site overrides a Button, Input, Textarea, or SelectTrigger radius", () => {
    const callSites = files.filter((file) => !file.includes(path.join("components", "ui")));
    const hits = callSites.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/<(?:Button|Input|Textarea|SelectTrigger)[^>]*?className=["{`][^>]*?rounded-/g)].map(
        () => path.relative(SRC, file)
      )
    );
    expect(hits).toEqual([]);
  });
});

describe("design rules hold in components and pages", () => {
  for (const rule of RULES) {
    it(`no ${rule.name}`, () => {
      const hits = files.flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .flatMap((line, i) =>
            rule.pattern.test(line) ? [`${path.relative(SRC, file)}:${i + 1}`] : []
          )
      );
      expect(hits).toEqual([]);
    });
  }
});

describe("surfaces that invert with the theme", () => {
  // surface-inverse is black in light mode but white in dark mode. A hero card may use it only
  // with data-hero-card, which keeps it a dark card in dark mode (see globals.css).
  it("every use of the inverse surface carries the dark-mode marker", () => {
    const offenders = files
      .filter((file) => /surface-inverse/.test(readFileSync(file, "utf8")))
      .filter((file) => !/data-hero-card/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it("loading placeholders never use the inverse surface", () => {
    const loading = files.filter((file) => /[\/]skeletons[\/]|loading.tsx$/.test(file));
    const offenders = loading
      .filter((file) => /surface-inverse|text-inverse/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(SRC, file));
    expect(offenders).toEqual([]);
    expect(loading.length).toBeGreaterThan(5);
  });
});
