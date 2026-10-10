import { describe, expect, it } from "vitest";

import { parseThemePreference, themeClass } from "@/lib/theme";

describe("theme cookie", () => {
  it.each([
    ["dark", "dark"],
    ["light", "light"],
    ["system", ""],
    [undefined, ""],
    ["dark hidden", ""],
    ["DARK", ""],
  ])("cookie %j puts class %j on <html>", (cookie, expected) => {
    expect(themeClass(parseThemePreference(cookie))).toBe(expected);
  });
});
