import { describe, expect, it } from "vitest";
import { deleteConfirmationMatches } from "./auth";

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
