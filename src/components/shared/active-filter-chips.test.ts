import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ActiveFilterChips } from "./active-filter-chips";

const noop = () => {};
const chip = (key: string, label: string) => ({ key, label, onRemove: noop });
const render = (chips: ReturnType<typeof chip>[]) => renderToStaticMarkup(createElement(ActiveFilterChips, { chips, onClearAll: noop }));

describe("ActiveFilterChips", () => {
  it("renders nothing without active filters", () => {
    expect(render([])).toBe("");
  });
  it("shows one removable chip without the clear-all button", () => {
    const html = render([chip("category", "หมวด: อาหาร")]);
    expect(html).toContain("หมวด: อาหาร");
    expect(html).toContain("ลบตัวกรอง หมวด: อาหาร");
    expect(html).not.toContain("ล้างทั้งหมด");
  });
  it("offers clear-all from two filters", () => {
    const html = render([chip("category", "หมวด: อาหาร"), chip("status", "สถานะ: รอตรวจสอบ")]);
    expect(html).toContain("ล้างทั้งหมด");
  });
});
