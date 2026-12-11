import { describe, expect, it } from "vitest";
import { MOBILE_TABS, NAV_ITEMS, WALLET_LINKS, SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM, isActivePath } from "./navigation";

const SIDEBAR = [...NAV_ITEMS, ...SECONDARY_NAV_ITEMS, SETTINGS_NAV_ITEM];

describe("sidebar navigation", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"],
    ["/bills", "/bills"], ["/budgets", "/budgets"], ["/reports", "/reports"],
    ["/balance-review", "/settings"], ["/goals", "/goals"],
    ["/statements", "/statements"], ["/accounts", "/wallet"], ["/accounts/transfers-review", "/wallet"], ["/wallet", "/wallet"],
    ["/settings", "/settings"], ["/settings/finance", "/settings"],
  ])("%s highlights only %s", (pathname, parent) => {
    expect(SIDEBAR.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([parent]);
  });
  it("has one wallet entry, and /accounts is no separate sidebar item", () => {
    expect(SIDEBAR.filter(item => item.href === "/accounts")).toEqual([]);
    expect(SIDEBAR.filter(item => item.label === "กระเป๋าบัตร")).toHaveLength(1);
  });
  it("lists both wallet tabs", () => {
    expect(WALLET_LINKS.map(link => link.href)).toEqual(["/wallet", "/accounts"]);
  });
  it("does not select the record group for a similarly named URL", () => {
    expect(isActivePath("/expenses-other", "/expenses")).toBe(false);
  });
});

describe("mobile tabs", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"], ["/bills", "/bills"],
    ["/more", "/more"], ["/budgets", "/more"], ["/reports", "/more"], ["/balance-review", "/more"], ["/goals", "/more"],
    ["/statements", "/more"], ["/accounts", "/more"], ["/wallet", "/more"], ["/settings/security", "/more"],
  ])("%s highlights only %s", (pathname, tab) => {
    expect(MOBILE_TABS.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([tab]);
  });
});
