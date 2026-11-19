import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import { cn } from "./utils";

const require = createRequire(import.meta.url);
const read = (specifier: string) => readFileSync(require.resolve(specifier), "utf8");

// The scales come from the design system: type steps are @utility rules in
// the tokens' Tailwind theme and the UI styles, shadows are --shadow-* theme vars.
const tokensCss = read("@pongpakbn/tokens/tailwind/theme-compat.css");
const uiCss = read("@pongpakbn/ui/styles.css");

const textNames = [...(tokensCss + uiCss).matchAll(/@utility text-([a-z0-9-]+)/g)].map((m) => m[1]);
const shadowNames = [...tokensCss.matchAll(/--shadow-([a-z0-9-]+):/g)].map((m) => m[1]);

describe("cn knows the design system's theme scales", () => {
  it("finds the token names it checks", () => {
    expect(textNames).toContain("heading-xl");
    expect(shadowNames).toEqual(expect.arrayContaining(["raised", "overlay", "modal"]));
  });

  it.each(textNames)("text-%s is a font size, not a color", (name) => {
    expect(cn(`text-${name}`, "text-text-brand")).toBe(`text-${name} text-text-brand`);
    expect(cn(`text-${name}`, "text-sm")).toBe("text-sm");
  });

  it.each(shadowNames)("shadow-%s is a shadow, not a shadow color", (name) => {
    expect(cn(`shadow-${name}`, "shadow-none")).toBe("shadow-none");
  });
});
