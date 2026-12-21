import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SLIDE_COMMIT_THRESHOLD, SlideCommit, shouldCommit, slideProgress } from "./slide-commit";

describe("slideProgress", () => {
  it("is the share of the travel covered", () => {
    expect(slideProgress(100, 200)).toBe(0.5);
  });
  it("clamps to 0..1", () => {
    expect(slideProgress(-40, 200)).toBe(0);
    expect(slideProgress(500, 200)).toBe(1);
  });
  it("never progresses on a track with no travel or a bad delta", () => {
    expect(slideProgress(50, 0)).toBe(0);
    expect(slideProgress(50, -10)).toBe(0);
    expect(slideProgress(Number.NaN, 200)).toBe(0);
  });
});

describe("shouldCommit", () => {
  it("commits at exactly 85% and above, springs back below", () => {
    expect(SLIDE_COMMIT_THRESHOLD).toBe(0.85);
    expect(shouldCommit(0.85)).toBe(true);
    expect(shouldCommit(1)).toBe(true);
    expect(shouldCommit(0.849)).toBe(false);
    expect(shouldCommit(0)).toBe(false);
  });
});

describe("SlideCommit markup", () => {
  const render = (props: Partial<Parameters<typeof SlideCommit>[0]> = {}) =>
    renderToStaticMarkup(createElement(SlideCommit, { label: "เลื่อนเพื่อบันทึก", onCommit: () => {}, ...props }));

  it("renders a focusable button thumb named by the label", () => {
    const html = render();
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="เลื่อนเพื่อบันทึก"');
    expect(html).toContain("wds-focus-ring");
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain("aria-busy");
  });
  it("disables the thumb when disabled", () => {
    expect(render({ disabled: true })).toContain('disabled=""');
  });
  it("disables the thumb and shows the busy label while busy", () => {
    const html = render({ busy: true, busyLabel: "กำลังบันทึก" });
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-label="กำลังบันทึก"');
  });
  it("uses the danger fill for the danger tone", () => {
    expect(render({ tone: "danger" })).toContain("bg-action-danger-default");
    expect(render()).toContain("bg-action-primary-default");
  });
});
