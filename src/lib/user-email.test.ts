import { describe, expect, it } from "vitest";

import { displayEmail } from "./user-email";

describe("displayEmail", () => {
  it("keeps a real address", () => expect(displayEmail("a@example.com")).toBe("a@example.com"));
  it("hides a placeholder address", () => expect(displayEmail("someone@workspace.invalid")).toBeNull());
  it("is null when there is none", () => { expect(displayEmail(null)).toBeNull(); expect(displayEmail(undefined)).toBeNull(); });
});
