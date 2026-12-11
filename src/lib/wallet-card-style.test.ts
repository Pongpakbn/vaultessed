import { describe, expect, it } from "vitest";
import { resolveCardStyle } from "./wallet-card-style";

describe("card style", () => {
  it("falls back to the coloured cards for anything unknown", () => {
    expect(["light", "dark", "color", "neon", null].map(resolveCardStyle)).toEqual(["light", "dark", "color", "color", "color"]);
  });
});
