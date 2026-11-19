import { describe, expect, it } from "vitest";

import { parseThemePreference, resolveTheme, SYSTEM_THEME_SCRIPT } from "@/lib/theme";

describe("theme cookie", () => {
  it.each([
    ["dark", "dark"],
    ["light", "light"],
    ["system", "system"],
    [undefined, "system"],
    ["dark hidden", "system"],
    ["DARK", "system"],
  ])("cookie %j reads as preference %j", (cookie, expected) => {
    expect(parseThemePreference(cookie)).toBe(expected);
  });
});

describe("resolveTheme", () => {
  it("an explicit choice ignores the OS setting", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("system follows the OS setting", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("no-flash script", () => {
  it("only reacts to the OS when the cookie is not an explicit light/dark", () => {
    expect(SYSTEM_THEME_SCRIPT).toContain("p!=='light'&&p!=='dark'");
    expect(SYSTEM_THEME_SCRIPT).toContain("prefers-color-scheme: dark");
  });
});
