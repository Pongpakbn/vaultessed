import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContextMeter, formatShare, segmentShares } from "./context-meter";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("segmentShares", () => {
  it("adds up to exactly 100% when the segments are the whole", () => {
    // Thirds would round to 33.33 x 3 = 99.99 without the largest-remainder step.
    const shares = segmentShares([100, 100, 100]);
    expect(sum(shares)).toBe(10_000);
    expect([...shares].sort()).toEqual([3333, 3333, 3334]);
  });
  it("stays at 100% for awkward satang amounts", () => {
    expect(sum(segmentShares([0.01, 0.02, 0.07, 1234.56, 9.99]))).toBe(10_000);
  });
  it("leaves the unfilled part of a larger total empty", () => {
    expect(segmentShares([250, 250], 1000)).toEqual([2500, 2500]);
  });
  it("lets segments larger than the total become the whole instead of overflowing", () => {
    const shares = segmentShares([600, 600], 1000);
    expect(sum(shares)).toBe(10_000);
    expect(shares).toEqual([5000, 5000]);
  });
  it("gives zero and negative segments no width, and an empty meter all zeros", () => {
    expect(segmentShares([100, 0, -50])).toEqual([10_000, 0, 0]);
    expect(segmentShares([0, 0])).toEqual([0, 0]);
    expect(segmentShares([])).toEqual([]);
    expect(segmentShares([100], 0)).toEqual([10_000]);
  });
});

describe("formatShare", () => {
  it("shows one decimal", () => {
    expect(formatShare(3333)).toBe("33.3%");
    expect(formatShare(10_000)).toBe("100.0%");
  });
});

describe("<ContextMeter>", () => {
  const segments = [
    { id: "a", label: "Safe to spend", value: 750, tone: "success" as const },
    { id: "b", label: "Bills", value: 250, tone: "warning" as const },
  ];
  it("names the group and offers one focusable button per segment with its amount and share", () => {
    const html = renderToStaticMarkup(createElement(ContextMeter, { segments, label: "Share of money" }));
    expect(html).toContain('aria-label="Share of money"');
    expect(html.match(/<button type="button"/g)).toHaveLength(2);
    expect(html).toContain("Safe to spend ฿750.00 (75.0%)");
    expect(html).toContain("width:75%");
  });
  it("can hide the legend", () => {
    expect(renderToStaticMarkup(createElement(ContextMeter, { segments, label: "x", showLegend: false }))).not.toContain("<button");
  });
});
