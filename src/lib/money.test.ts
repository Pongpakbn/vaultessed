import { describe, expect, it } from "vitest";

import { hasAtMostTwoDecimals } from "@/lib/money";

describe("hasAtMostTwoDecimals", () => {
  it.each([19.99, 1.15, 2.3, 0.1, 5, 1000.5])("accepts %s", value => expect(hasAtMostTwoDecimals(value)).toBe(true));
  it.each([1.005, 0.001, 10.999])("rejects %s", value => expect(hasAtMostTwoDecimals(value)).toBe(false));
});
