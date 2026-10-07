import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "./auth";

describe("sanitizeNextPath", () => {
  it.each(["/", "/expenses", "/settings/finance?tab=1#top", "/a/b%2Fc"])(
    "keeps same-site path %s",
    (value) => {
      expect(sanitizeNextPath(value)).toBe(value);
    },
  );

  it.each([
    null,
    "",
    "expenses",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "\\/evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/%5Cevil.com",
  ])("rejects %j", (value) => {
    expect(sanitizeNextPath(value)).toBeNull();
  });
});
