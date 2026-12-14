import { describe, expect, it } from "vitest";
import { cardWheelDelta, stackPosition } from "./card-stack";

describe("wallet carousel", () => {
  it("keeps the current card centred, full size and above its neighbours", () => {
    const current = stackPosition(0);
    expect(current.transform).toBe("translate3d(0%, 0, 0) scale(1) rotate(0deg)");
    expect(current.opacity).toBe(1);
    for (const offset of [-1, 1]) expect(stackPosition(offset).zIndex).toBeLessThan(current.zIndex);
  });
  it("shows the previous and next cards equally on opposite sides", () => {
    const left = stackPosition(-1), right = stackPosition(1);
    expect(left.opacity).toBe(right.opacity);
    expect(left.opacity).toBeGreaterThan(0);
    expect(left.zIndex).toBe(right.zIndex);
    expect(left.transform).toContain("translate3d(-94%, 0, 0)");
    expect(right.transform).toContain("translate3d(94%, 0, 0)");
    expect(left.transform).not.toContain("translateY");
    expect(right.transform).not.toContain("translateY");
  });
  it("hides cards beyond the immediate neighbours on both ends", () => {
    for (const offset of [-10, -2, 2, 10]) expect(stackPosition(offset).opacity).toBe(0);
  });
  it("uses the dominant wheel axis without adding diagonal movement twice", () => {
    expect(cardWheelDelta(0, 100)).toBe(100);
    expect(cardWheelDelta(-100, 4)).toBe(-100);
    expect(cardWheelDelta(10, -80)).toBe(-80);
    expect(cardWheelDelta(0, 0)).toBe(0);
  });
});
