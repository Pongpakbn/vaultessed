import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageSkeleton, type PageSkeletonLayout } from "./page-skeleton";

const LAYOUTS: PageSkeletonLayout[] = ["dashboard", "list", "cards", "reports", "table", "form"];

describe("PageSkeleton", () => {
  it.each(LAYOUTS)("%s layout draws skeleton blocks and announces loading", (layout) => {
    const html = renderToStaticMarkup(createElement(PageSkeleton, { layout }));
    expect(html).toContain('data-slot="skeleton"');
    expect(html).toContain("Loading");
  });

  it("draws the page's real heading when given one, and only skeletons when not", () => {
    const withTitle = renderToStaticMarkup(createElement(PageSkeleton, { layout: "reports", title: "Reports", description: "สรุป" }));
    expect(withTitle).toContain("<h1");
    expect(withTitle).toContain("Reports");
    const without = renderToStaticMarkup(createElement(PageSkeleton, { layout: "dashboard" }));
    expect(without).not.toContain("<h1");
  });

  it("never uses the inverse surface, which is white in dark mode", () => {
    for (const layout of LAYOUTS) {
      const html = renderToStaticMarkup(createElement(PageSkeleton, { layout, title: "x" }));
      expect(html).not.toMatch(/surface-inverse|text-inverse/);
    }
  });
});
