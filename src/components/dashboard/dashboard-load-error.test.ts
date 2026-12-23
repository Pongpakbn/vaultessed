import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardLoadError } from "./dashboard-load-error";

describe("DashboardLoadError", () => {
  it("offers a retry and does not claim anything was saved", () => {
    const html = renderToStaticMarkup(createElement(DashboardLoadError, { error: "Could not connect", onRetry: () => {} }));
    expect(html).toContain("Could not load the dashboard");
    expect(html).toContain("Try again");
    expect(html).not.toContain("saved");
  });
});
