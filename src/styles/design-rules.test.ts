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
  { name: "native date input (use DatePicker)", pattern: /type=["']date["']/ },
];

describe("buttons and text fields use the md radius, never a pill", () => {
  const CONTROLS = [
    ["button.tsx", /const buttonVariants = cva\(\s*"([^"]+)"/],
    ["input.tsx", /data-slot="input"[\s\S]*?cn\(\s*"([^"]+)"/],
    ["textarea.tsx", /data-slot="textarea"[\s\S]*?cn\(\s*"([^"]+)"/],
    ["select.tsx", /data-slot="select-trigger"[\s\S]*?cn\(\s*"([^"]+)"/],
  ] as const;

  for (const [file, base] of CONTROLS) {
    it(file, () => {
      const source = readFileSync(path.join(SRC, "components", "ui", file), "utf8");
      const classes = source.match(base)?.[1].split(/\s+/) ?? [];
      expect(classes.filter((c) => c.startsWith("rounded-"))).toEqual(["rounded-md"]);
    });
  }

  it("no call site overrides a Button, Input, Textarea, or SelectTrigger radius", () => {
    const callSites = files.filter((file) => !file.includes(path.join("components", "ui")));
    const hits = callSites.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/<(?:Button|Input|Textarea|SelectTrigger)\b[^>]*?className=["{`][^>]*?\brounded-/g)].map(
        () => path.relative(SRC, file)
      )
    );
    expect(hits).toEqual([]);
  });
});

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
