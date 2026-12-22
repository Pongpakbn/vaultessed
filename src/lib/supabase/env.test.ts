import { describe, expect, it } from "vitest";
import { describeError } from "./env";

describe("readable action and database failures", () => {
  it("reads PostgREST errors without rendering [object Object]", () => {
    expect(describeError({ code: "PGRST205", message: "Missing relation" })).toBe("Missing relation");
    expect(describeError(new Error("Network unavailable"))).toBe("Network unavailable");
  });
  it("uses a readable fallback for unexpected responses", () => {
    for (const cause of [null, undefined, { code: "unknown" }, 42]) {
      expect(describeError(cause)).toBe("Something went wrong. Please try again");
    }
  });
});
