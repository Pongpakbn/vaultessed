import { describe, expect, it } from "vitest";
import { MOBILE_TABS, NAV_ITEMS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, isActivePath } from "./navigation";

const SIDEBAR = [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM];

describe("sidebar navigation", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"],
    ["/bills", "/bills"], ["/budgets", "/budgets"], ["/reports", "/reports"],
    ["/plans", "/plans"], ["/balance-review", "/plans"],
    ["/statements", "/statements"], ["/accounts", "/accounts"],
    ["/settings", "/settings"], ["/settings/finance", "/settings"],
  ])("%s highlights only %s", (pathname, parent) => {
    expect(SIDEBAR.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([parent]);
  });
  it("does not select the record group for a similarly named URL", () => {
    expect(isActivePath("/expenses-other", "/expenses")).toBe(false);
  });
});

describe("mobile tabs", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"], ["/bills", "/bills"],
    ["/more", "/more"], ["/budgets", "/more"], ["/reports", "/more"], ["/plans", "/more"],
    ["/statements", "/more"], ["/accounts", "/more"], ["/settings/security", "/more"],
  ])("%s highlights only %s", (pathname, tab) => {
    expect(MOBILE_TABS.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([tab]);
  });
});
