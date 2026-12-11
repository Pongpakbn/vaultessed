import { describe, expect, it } from "vitest";
import { stackPosition } from "./card-stack";

describe("card stack layout", () => {
  it("puts the chosen card in front at full size", () => {
    expect(stackPosition(0)).toEqual({ transform: "translateY(0px) scale(1)", opacity: 1, zIndex: 30 });
  });
  it("sits later cards behind, lower and smaller, and stops showing past three", () => {
    expect(stackPosition(1).zIndex).toBeLessThan(stackPosition(0).zIndex);
    expect(stackPosition(2).transform).toBe("translateY(32px) scale(0.88)");
    expect(stackPosition(3).opacity).toBe(1);
    expect(stackPosition(4)).toMatchObject({ opacity: 0, transform: stackPosition(3).transform });
  });
  it("lifts a passed card away, above the rest", () => {
    const gone = stackPosition(-1);
    expect(gone.opacity).toBe(0);
    expect(gone.zIndex).toBeGreaterThan(stackPosition(0).zIndex);
  });
});
