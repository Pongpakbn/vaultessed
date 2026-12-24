import { describe, expect, it } from "vitest";
import { MOBILE_TABS, MORE_ITEMS, NAV_ITEMS, PLAN_NAV_ITEMS, REPORTS_NAV_ITEM, SETTINGS_NAV_ITEM, addActions, isActivePath } from "./navigation";

const SIDEBAR = [...NAV_ITEMS, ...PLAN_NAV_ITEMS, REPORTS_NAV_ITEM, SETTINGS_NAV_ITEM];

describe("sidebar navigation", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"],
    ["/bills", "/bills"], ["/budgets", "/budgets"], ["/reports", "/reports"],
    ["/balance-review", "/settings"], ["/goals", "/goals"],
    ["/statements", "/expenses"], ["/calendar", "/expenses"], ["/accounts", "/wallet"], ["/accounts/transfers-review", "/wallet"], ["/wallet", "/wallet"],
    ["/settings", "/settings"], ["/settings/finance", "/settings"],
  ])("%s highlights only %s", (pathname, parent) => {
    expect(SIDEBAR.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([parent]);
  });
  it("has one wallet entry, and /accounts is no separate sidebar item", () => {
    expect(SIDEBAR.filter(item => item.href === "/accounts")).toEqual([]);
    expect(SIDEBAR.filter(item => item.label === "Accounts & cards")).toHaveLength(1);
  });
  it("is the five pillars, with bills, budgets and goals under วางแผน", () => {
    expect(NAV_ITEMS.map(item => item.label)).toEqual(["Overview", "Transactions", "Accounts & cards"]);
    expect(PLAN_NAV_ITEMS.map(item => item.href)).toEqual(["/bills", "/budgets", "/goals"]);
    expect(REPORTS_NAV_ITEM.href).toBe("/reports");
  });
  it("lists on the mobile More page what is not a bottom tab", () => {
    expect(MORE_ITEMS.map(item => item.href)).toEqual(["/wallet", "/budgets", "/goals", "/reports"]);
  });
  it("does not select the record group for a similarly named URL", () => {
    expect(isActivePath("/expenses-other", "/expenses")).toBe(false);
  });
});

describe("mobile add button", () => {
  const CHOICES = [["Add cash expense", "/expenses?add=1"], ["Import statement", "/statements"]];
  const choices = (pathname: string) => addActions(pathname).map(action => [action.label, action.href]);

  it.each(["/", "/expenses", "/incomes", "/calendar", "/reports", "/statements", "/accounts/transfers-review"])(
    "%s offers a cash entry first, then the statement import",
    pathname => { expect(choices(pathname)).toEqual(CHOICES); },
  );
  it.each([
    ["/bills", "Add recurring bill", "/bills?add=1"], ["/budgets", "Add budget", "/budgets?add=1"], ["/goals", "Add savings goal", "/goals?add=1"],
    ["/wallet", "Add account", "/wallet?view=manage&add=1"], ["/wallet/acc-1", "Add account", "/wallet?view=manage&add=1"],
  ])("%s keeps its own single action", (pathname, label, href) => {
    expect(choices(pathname)).toEqual([[label, href]]);
  });
});

describe("mobile tabs", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"], ["/bills", "/bills"],
    ["/more", "/more"], ["/budgets", "/more"], ["/reports", "/more"], ["/balance-review", "/more"], ["/goals", "/more"],
    ["/statements", "/expenses"], ["/accounts", "/more"], ["/wallet", "/more"], ["/settings/security", "/more"],
  ])("%s highlights only %s", (pathname, tab) => {
    expect(MOBILE_TABS.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([tab]);
  });
});
