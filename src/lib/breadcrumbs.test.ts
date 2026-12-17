import { describe, expect, it } from "vitest";
import { breadcrumbsFor } from "./breadcrumbs";

describe("breadcrumbsFor", () => {
  it("starts a trail at the page's own section, not at the dashboard", () => {
    expect(breadcrumbsFor("/")).toEqual([{ label: "ภาพรวม" }]);
    expect(breadcrumbsFor("/reports")).toEqual([{ label: "รายงาน" }]);
    expect(breadcrumbsFor("/wallet")).toEqual([{ label: "บัญชีและบัตร" }]);
  });

  it("never uses a sidebar group label: the planning pages are a single level", () => {
    for (const path of ["/bills", "/budgets", "/goals"]) expect(breadcrumbsFor(path)).toHaveLength(1);
  });

  it("puts expenses, income and statement import under รายการ, linked", () => {
    expect(breadcrumbsFor("/expenses")).toEqual([{ label: "รายการ", href: "/expenses" }, { label: "รายจ่าย" }]);
    expect(breadcrumbsFor("/incomes")).toEqual([{ label: "รายการ", href: "/expenses" }, { label: "รายรับ" }]);
    expect(breadcrumbsFor("/calendar")).toEqual([{ label: "รายการ", href: "/expenses" }, { label: "ปฏิทิน" }]);
  });

  it("names a single card's page under the wallet list", () => {
    expect(breadcrumbsFor("/wallet/abc")).toEqual([{ label: "บัญชีและบัตร", href: "/wallet" }, { label: "รายละเอียดบัตร" }]);
  });

  it("links each ancestor of a nested page", () => {
    expect(breadcrumbsFor("/settings/appearance")).toEqual([{ label: "ตั้งค่า", href: "/settings" }, { label: "การแสดงผล" }]);
    expect(breadcrumbsFor("/accounts/transfers-review")).toEqual([
      { label: "บัญชีและบัตร", href: "/wallet" },
      { label: "ตรวจรายการโอน" },
    ]);
  });

  it("ignores a trailing slash, falls back to the nearest listed parent, and is empty for an unknown top-level page", () => {
    expect(breadcrumbsFor("/bills/")).toHaveLength(1);
    expect(breadcrumbsFor("/bills/new").at(-1)).toEqual({ label: "บิล", href: "/bills" });
    expect(breadcrumbsFor("/nope")).toEqual([]);
  });
});
