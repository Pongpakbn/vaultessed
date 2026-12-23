import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, wheelPoint } from "./color";

describe("hsv colors", () => {
  it("reads primaries, grey and black", () => {
    expect(hexToHsv("#ff0000")).toEqual({ h: 0, s: 1, v: 1 });
    expect(hexToHsv("#00ff00")).toEqual({ h: 120, s: 1, v: 1 });
    expect(hexToHsv("#0000ff")).toEqual({ h: 240, s: 1, v: 1 });
    expect(hexToHsv("#808080")).toMatchObject({ h: 0, s: 0 });
    expect(hexToHsv("#000000")).toEqual({ h: 0, s: 0, v: 0 });
  });
  it("round-trips colors through hsv", () => {
    for (const hex of ["#3b82f6", "#ffff66", "#12ab34", "#7c3aed", "#ffffff", "#000000", "#fbbf24", "#ff00ff"]) expect(hsvToHex(hexToHsv(hex))).toBe(hex);
  });
});

describe("wheel points", () => {
  it("runs hue clockwise from the right and saturation outwards, stopping at the rim", () => {
    expect(wheelPoint(10, 0, 10)).toEqual({ h: 0, s: 1 });
    expect(wheelPoint(0, 5, 10).h).toBeCloseTo(90);
    expect(wheelPoint(-5, 0, 10)).toEqual({ h: 180, s: 0.5 });
    expect(wheelPoint(0, -10, 10).h).toBeCloseTo(270);
    expect(wheelPoint(0, 0, 10).s).toBe(0);
    expect(wheelPoint(30, 40, 10).s).toBe(1);
  });
});
