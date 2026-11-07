import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanningState } from "./plans-content";

describe("planning section states", () => {
  it.each(["loading", "error"] as const)("does not render empty financial data while %s", status => {
    const html = renderToStaticMarkup(createElement(PlanningState, { section: { status, data: null, retry: () => {} } }, "ยอดรวม ฿0.00"));
    expect(html).not.toContain("ยอดรวม ฿0.00");
    expect(html).toContain(status === "loading" ? "กำลังโหลดข้อมูล" : "ยังสรุปยอดไม่ได้");
  });
  it("renders successful empty state only after loading succeeds", () => {
    const html = renderToStaticMarkup(createElement(PlanningState, { section: { status: "ready", data: [], retry: () => {} } }, "ยังไม่มีบิล"));
    expect(html).toContain("ยังไม่มีบิล");
  });
});
