import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardLoadError } from "./dashboard-load-error";

describe("loading after a successful write", () => {
  it.each(["expense", "income"] as const)("confirms the %s was saved and offers only a read retry", kind => {
    const html = renderToStaticMarkup(createElement(DashboardLoadError, { saved: { kind, amount: 55 }, error: "เชื่อมต่อไม่สำเร็จ", onRetry: () => {} }));
    expect(html).toContain(`บันทึก${kind === "expense" ? "รายจ่าย" : "รายรับ"}`);
    expect(html).toContain("฿55.00 สำเร็จแล้ว");
    expect(html).toContain("ไม่ต้องบันทึกรายการเดิมซ้ำ");
    expect(html).toContain("โหลดข้อมูลล่าสุด");
    expect(html).not.toContain("บันทึกไม่สำเร็จ");
  });
  it("does not claim anything was saved when the initial read fails", () => {
    const html = renderToStaticMarkup(createElement(DashboardLoadError, { error: "เชื่อมต่อไม่สำเร็จ", onRetry: () => {} }));
    expect(html).toContain("โหลดข้อมูลแดชบอร์ดไม่สำเร็จ");
    expect(html).toContain("ลองใหม่");
    expect(html).not.toContain("สำเร็จแล้ว");
  });
});
