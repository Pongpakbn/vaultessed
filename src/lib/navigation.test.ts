import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isActivePath } from "./navigation";

describe("task navigation", () => {
  it.each([
    ["/", "/"], ["/expenses", "/expenses"], ["/incomes", "/expenses"],
    ["/accounts", "/expenses"], ["/statements", "/expenses"],
    ["/plans", "/plans"], ["/bills", "/plans"], ["/budgets", "/plans"],
    ["/settings/finance", "/plans"], ["/balance-review", "/plans"], ["/reports", "/reports"],
  ])("%s highlights only its parent %s", (pathname, parent) => {
    expect(NAV_ITEMS.filter(item => isActivePath(pathname, item.href)).map(item => item.href)).toEqual([parent]);
  });
  it("does not select the record group for a similarly named URL", () => {
    expect(isActivePath("/expenses-other", "/expenses")).toBe(false);
  });
});
