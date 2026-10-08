import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { cn } from "./utils";

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, "..", file), "utf8");

function themeNames(css: string, namespace: string): string[] {
  const pattern = new RegExp(`--${namespace}-([a-z0-9-]+?):`, "g");
  return [...css.matchAll(pattern)]
    .map((m) => m[1])
    .filter((name) => !name.includes("--"));
}

const textNames = themeNames(read("styles/tokens/typography.css"), "text");
const shadowNames = [
  ...themeNames(read("styles/tokens/spacing.css"), "shadow"),
  ...themeNames(read("app/globals.css"), "shadow"),
];

describe("cn knows the custom theme scales", () => {
  it("finds the token names it checks", () => {
    expect(textNames).toContain("h1");
    expect(shadowNames).toEqual(expect.arrayContaining(["brand", "card"]));
  });

  it.each(textNames)("text-%s is a font size, not a color", (name) => {
    expect(cn(`text-${name}`, "text-primary")).toBe(`text-${name} text-primary`);
    expect(cn(`text-${name}`, "text-sm")).toBe("text-sm");
  });

  it.each(shadowNames)("shadow-%s is a shadow, not a shadow color", (name) => {
    expect(cn(`shadow-${name}`, "shadow-none")).toBe("shadow-none");
  });
});
