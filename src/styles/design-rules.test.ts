import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "..");
// The specimen page renders raw values on purpose.
const EXEMPT = [path.join("components", "design-system")];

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
];

describe("DESIGN.md rules hold in components and pages", () => {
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
