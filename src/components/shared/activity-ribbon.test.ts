import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActivityRibbon, deltaAt, formatDelta, nearestIndex, ribbonGeometry, stepIndex } from "./activity-ribbon";

describe("nearestIndex", () => {
  it("maps the pointer's share of the width to the closest point", () => {
    expect(nearestIndex(0, 5)).toBe(0);
    expect(nearestIndex(0.5, 5)).toBe(2);
    expect(nearestIndex(0.6, 5)).toBe(2);
    expect(nearestIndex(0.63, 5)).toBe(3);
    expect(nearestIndex(1, 5)).toBe(4);
  });
  it("clamps outside the plot and survives one point, none or NaN", () => {
    expect(nearestIndex(-3, 5)).toBe(0);
    expect(nearestIndex(9, 5)).toBe(4);
    expect(nearestIndex(0.5, 1)).toBe(0);
    expect(nearestIndex(0.5, 0)).toBe(0);
    expect(nearestIndex(Number.NaN, 5)).toBe(0);
  });
});

describe("deltaAt", () => {
  it("is the change from the point before, in whole satang", () => {
    expect(deltaAt([100, 1300, 850], 1)).toBe(1200);
    expect(deltaAt([100, 1300, 850], 2)).toBe(-450);
    expect(deltaAt([0.1, 0.3], 1)).toBe(0.2);
  });
  it("has nothing to compare on the first point or out of range", () => {
    expect(deltaAt([100, 200], 0)).toBeNull();
    expect(deltaAt([100, 200], 5)).toBeNull();
  });
});

describe("formatDelta", () => {
  it("always shows the direction", () => {
    expect(formatDelta(1200)).toBe("+฿1,200.00");
    expect(formatDelta(-450)).toBe("−฿450.00");
    expect(formatDelta(0)).toBe("฿0.00");
  });
});

describe("stepIndex", () => {
  it("steps one point and stops at the ends", () => {
    expect(stepIndex("ArrowRight", 2, 5)).toBe(3);
    expect(stepIndex("ArrowLeft", 2, 5)).toBe(1);
    expect(stepIndex("ArrowLeft", 0, 5)).toBe(0);
    expect(stepIndex("ArrowRight", 4, 5)).toBe(4);
  });
  it("jumps with Home and End and ignores other keys", () => {
    expect(stepIndex("Home", 3, 5)).toBe(0);
    expect(stepIndex("End", 1, 5)).toBe(4);
    expect(stepIndex("Tab", 1, 5)).toBeNull();
  });
});

describe("ribbonGeometry", () => {
  it("puts the lowest value at the bottom and the highest at the top, left to right", () => {
    const { points } = ribbonGeometry([0, 10]);
    expect(points[0]).toEqual({ x: 0, y: 36 });
    expect(points[1]).toEqual({ x: 100, y: 4 });
  });
  it("draws a flat series on the middle line", () => {
    expect(ribbonGeometry([5, 5, 5]).points.map(p => p.y)).toEqual([20, 20, 20]);
  });
  it("centres a single point and closes the area at the baseline", () => {
    const { points, area } = ribbonGeometry([7]);
    expect(points).toEqual([{ x: 50, y: 20 }]);
    expect(area.endsWith("Z")).toBe(true);
  });
});

describe("<ActivityRibbon>", () => {
  const data = [
    { date: "2026-12-01", label: "1 ธ.ค.", value: 1000 },
    { date: "2026-12-02", label: "2 ธ.ค.", value: 2200 },
  ];
  it("is a keyboard-focusable slider named for screen readers, reading out the latest day at rest", () => {
    const html = renderToStaticMarkup(createElement(ActivityRibbon, { data, label: "แนวโน้ม" }));
    expect(html).toContain('role="slider"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-label="แนวโน้ม"');
    expect(html).toContain("฿2,200.00");
    expect(html).toContain("+฿1,200.00");
  });
  it("renders nothing without data", () => {
    expect(renderToStaticMarkup(createElement(ActivityRibbon, { data: [], label: "x" }))).toBe("");
  });
});
