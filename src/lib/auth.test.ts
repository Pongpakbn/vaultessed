import { describe, expect, it } from "vitest";
import {
  authErrorMessage,
  deleteConfirmationMatches,
  sanitizeNextPath,
} from "./auth";

describe("authErrorMessage", () => {
  it("explains a reused password in Thai", () => {
    expect(
      authErrorMessage(new Error("New password should be different from the old password."))
    ).toBe("รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม");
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
