import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import {
  authErrorMessage,
  deleteConfirmationMatches,
  parseUsername,
  sanitizeNextPath,
  USERNAME_PATTERN,
  validateRegistration,
} from "./auth";

describe("authErrorMessage", () => {
  it("explains a reused password in Thai", () => {
    expect(
      authErrorMessage(new Error("New password should be different from the old password."))
    ).toBe("The new password must be different from the old one");
  });

  it("reports bad credentials in terms of username, not email", () => {
    expect(authErrorMessage(new Error("Invalid login credentials"))).toBe(
      "Wrong username or password"
    );
  });
});

describe("parseUsername", () => {
  it.each([
    ["verify.bot", "verify.bot"],
    ["  Max_01 ", "max_01"],
    ["abc", "abc"],
    ["a".repeat(20), "a".repeat(20)],
  ])("accepts %j as %j", (raw, username) => {
    expect(parseUsername(raw)).toEqual({ ok: true, username });
  });

  it.each(["", "  ", "ab", "a".repeat(21), "max-b", "max b", "แม็กซ์", "me@example.com", "max+1"])(
    "rejects %j",
    (raw) => {
      expect(parseUsername(raw).ok).toBe(false);
    }
  );

  it("uses the same pattern as the database CHECK", () => {
    const sql = readFileSync("supabase/migrations/030_profile_username.sql", "utf8");
    const checks = [...sql.matchAll(/~ '([^']+)'/g)].map((match) => match[1]);
    expect(checks.length).toBeGreaterThan(0);
    expect(new Set(checks)).toEqual(new Set([USERNAME_PATTERN.source]));
  });
});

describe("validateRegistration", () => {
  const valid = {
    username: "max.b",
    displayName: "Max",
    email: "max@example.com",
    password: "password1",
    confirmPassword: "password1",
  };

  it("passes a complete form", () => {
    expect(validateRegistration(valid)).toEqual({});
  });

  it("flags every bad field at once", () => {
    expect(
      Object.keys(
        validateRegistration({
          username: "x",
          displayName: " ",
          email: "nope",
          password: "short",
          confirmPassword: "other",
        })
      ).sort()
    ).toEqual(["confirmPassword", "displayName", "email", "password", "username"]);
  });
});

describe("deleteConfirmationMatches", () => {
  it("accepts the account's own email, ignoring case and spaces", () => {
    expect(deleteConfirmationMatches(" Me@Example.com ", "me@example.com")).toBe(true);
  });

  it.each([["", "me@example.com"], ["other@example.com", "me@example.com"], ["me@example.com", undefined]])(
    "rejects %j for %j",
    (typed, email) => {
      expect(deleteConfirmationMatches(typed, email)).toBe(false);
    }
  );
});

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
