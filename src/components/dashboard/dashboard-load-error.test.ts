import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardLoadError } from "./dashboard-load-error";

describe("loading after a successful write", () => {
  it.each(["expense", "income"] as const)("confirms the %s was saved and offers only a read retry", kind => {
    const html = renderToStaticMarkup(createElement(DashboardLoadError, { saved: { kind, amount: 55 }, error: "Could not connect", onRetry: () => {} }));
    expect(html).toContain(`${kind === "expense" ? "Expense" : "Income"} of ฿55.00 saved`);
    expect(html).toContain("Do not record it again");
    expect(html).toContain("Refresh data");
    expect(html).not.toContain("Could not save");
  });
  it("does not claim anything was saved when the initial read fails", () => {
    const html = renderToStaticMarkup(createElement(DashboardLoadError, { error: "Could not connect", onRetry: () => {} }));
    expect(html).toContain("Could not load the dashboard");
    expect(html).toContain("Try again");
    expect(html).not.toContain("saved");
  });
});
