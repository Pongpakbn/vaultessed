import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

const render = (props: Record<string, unknown>, label = "บันทึก") => renderToStaticMarkup(createElement(Button, props, label));

describe("Button type", () => {
  // The design system Button defaults to type="button"; this app's Buttons were written against a
  // button that submits its form. A form button with no type must keep submitting on click.
  it("submits its form by default, like a plain <button>", () => {
    expect(render({})).toContain('type="submit"');
  });

  it("keeps an explicit type", () => {
    expect(render({ type: "button" })).toContain('type="button"');
    expect(render({ type: "reset" })).toContain('type="reset"');
  });

  it("treats an explicit undefined type like no type", () => {
    expect(render({ type: undefined })).toContain('type="submit"');
  });

  it("does not put a button type on an element rendered through render (e.g. a link)", () => {
    const html = render({ render: createElement("a", { href: "/settings" }) }, "ตั้งค่า");
    expect(html).toContain("<a");
    expect(html).not.toMatch(/type="(submit|button)"/);
  });
});
