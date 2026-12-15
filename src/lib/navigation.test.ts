import { describe, expect, it } from "vitest";
import { MOBILE_TABS, MORE_ITEMS, NAV_ITEMS, PLAN_NAV_ITEMS, REPORTS_NAV_ITEM, WALLET_LINKS, SETTINGS_NAV_ITEM, addAction, isActivePath } from "./navigation";

const SIDEBAR = [...NAV_ITEMS, ...PLAN_NAV_ITEMS, REPORTS_NAV_ITEM, SETTINGS_NAV_ITEM];

describe("sidebar navigation", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"],
    ["/bills", "/bills"], ["/budgets", "/budgets"], ["/reports", "/reports"],
    ["/balance-review", "/settings"], ["/goals", "/goals"],
    ["/statements", "/expenses"], ["/accounts", "/wallet"], ["/accounts/transfers-review", "/wallet"], ["/wallet", "/wallet"],
    ["/settings", "/settings"], ["/settings/finance", "/settings"],
  ])("%s highlights only %s", (pathname, parent) => {
    expect(SIDEBAR.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([parent]);
  });
  it("has one wallet entry, and /accounts is no separate sidebar item", () => {
    expect(SIDEBAR.filter(item => item.href === "/accounts")).toEqual([]);
    expect(SIDEBAR.filter(item => item.label === "บัญชีและบัตร")).toHaveLength(1);
  });
  it("is the five pillars, with bills, budgets and goals under วางแผน", () => {
    expect(NAV_ITEMS.map(item => item.label)).toEqual(["ภาพรวม", "รายการ", "บัญชีและบัตร"]);
    expect(PLAN_NAV_ITEMS.map(item => item.href)).toEqual(["/bills", "/budgets", "/goals"]);
    expect(REPORTS_NAV_ITEM.href).toBe("/reports");
  });
  it("lists on the mobile More page what is not a bottom tab", () => {
    expect(MORE_ITEMS.map(item => item.href)).toEqual(["/wallet", "/budgets", "/goals", "/reports"]);
  });
  it("lists both wallet tabs", () => {
    expect(WALLET_LINKS.map(link => link.href)).toEqual(["/wallet", "/accounts"]);
    expect(WALLET_LINKS.map(link => link.label)).toEqual(["บัตรของฉัน", "จัดการบัญชีและเงินโอน"]);
  });
  it("does not select the record group for a similarly named URL", () => {
    expect(isActivePath("/expenses-other", "/expenses")).toBe(false);
  });
});

describe("mobile add button", () => {
  it.each([
    ["/expenses", "/expenses?add=1"], ["/incomes", "/incomes?add=1"], ["/bills", "/bills?add=1"], ["/budgets", "/budgets?add=1"],
    ["/goals", "/goals?add=1"], ["/accounts", "/accounts?add=1"], ["/wallet", "/accounts?add=1"],
    ["/wallet", "/accounts?add=1"], ["/wallet/acc-1", "/accounts?add=1"], ["/", "/#quick-entry"], ["/reports", "/#quick-entry"], ["/statements", "/#quick-entry"], ["/accounts/transfers-review", "/#quick-entry"],
  ])("%s adds via %s", (pathname, href) => {
    expect(addAction(pathname).href).toBe(href);
  });
  it("names what it adds", () => {
    expect(addAction("/incomes").label).toBe("เพิ่มรายรับ");
    expect(addAction("/reports").label).toBe("เพิ่มรายการ");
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
