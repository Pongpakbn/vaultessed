import { describe, expect, it } from "vitest";

import { pageRangeLabel, pageWindow } from "./pagination";

describe("pageWindow", () => {
  it("slices the first page", () => {
    expect(pageWindow(87, 1, 10)).toEqual({ page: 1, pageCount: 9, start: 0, end: 10 });
  });

  it("ends the last page at the last row", () => {
    expect(pageWindow(87, 9, 10)).toEqual({ page: 9, pageCount: 9, start: 80, end: 87 });
  });

  it("clamps a page past the end, e.g. after the last row of a page is deleted", () => {
    expect(pageWindow(80, 9, 10)).toEqual({ page: 8, pageCount: 8, start: 70, end: 80 });
  });

  it("clamps a page below 1", () => {
    expect(pageWindow(25, 0, 10).page).toBe(1);
  });

  it("keeps one empty page when there are no rows", () => {
    expect(pageWindow(0, 3, 20)).toEqual({ page: 1, pageCount: 1, start: 0, end: 0 });
  });

  it("follows the page size", () => {
    expect(pageWindow(87, 2, 50)).toEqual({ page: 2, pageCount: 2, start: 50, end: 87 });
  });
});

describe("pageRangeLabel", () => {
  it("reads the 1-based range and the total", () => {
    expect(pageRangeLabel(pageWindow(87, 2, 10), 87)).toBe("Showing 11–20 of 87 entries");
  });
});
