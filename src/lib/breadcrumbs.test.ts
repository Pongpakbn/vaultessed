import { describe, expect, it } from "vitest";
import { breadcrumbsFor } from "./breadcrumbs";

describe("breadcrumbsFor", () => {
  it("starts a trail at the page's own section, not at the dashboard", () => {
    expect(breadcrumbsFor("/")).toEqual([{ label: "Overview" }]);
    expect(breadcrumbsFor("/reports")).toEqual([{ label: "Reports" }]);
    expect(breadcrumbsFor("/wallet")).toEqual([{ label: "Accounts & cards" }]);
  });

  it("never uses a sidebar group label: the planning pages are a single level", () => {
    for (const path of ["/bills", "/budgets", "/goals"]) expect(breadcrumbsFor(path)).toHaveLength(1);
  });

  it("puts expenses, income and statement import under รายการ, linked", () => {
    expect(breadcrumbsFor("/expenses")).toEqual([{ label: "Transactions", href: "/expenses" }, { label: "Expenses" }]);
    expect(breadcrumbsFor("/incomes")).toEqual([{ label: "Transactions", href: "/expenses" }, { label: "Income" }]);
    expect(breadcrumbsFor("/calendar")).toEqual([{ label: "Transactions", href: "/expenses" }, { label: "Calendar" }]);
  });

  it("names a single card's page under the wallet list", () => {
    expect(breadcrumbsFor("/wallet/abc")).toEqual([{ label: "Accounts & cards", href: "/wallet" }, { label: "Card details" }]);
  });

  it("links each ancestor of a nested page", () => {
    expect(breadcrumbsFor("/settings/appearance")).toEqual([{ label: "Settings", href: "/settings" }, { label: "Appearance" }]);
    expect(breadcrumbsFor("/accounts/transfers-review")).toEqual([
      { label: "Accounts & cards", href: "/wallet" },
      { label: "Check transfers" },
    ]);
  });

  it("ignores a trailing slash, falls back to the nearest listed parent, and is empty for an unknown top-level page", () => {
    expect(breadcrumbsFor("/bills/")).toHaveLength(1);
    expect(breadcrumbsFor("/bills/new").at(-1)).toEqual({ label: "Bills", href: "/bills" });
    expect(breadcrumbsFor("/nope")).toEqual([]);
  });
});
