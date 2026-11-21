import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FieldSelect } from "./field-select";

const options = [
  { value: "a", label: "บัญชี A" },
  { value: "b", label: "บัญชี B" },
];
const noop = () => {};

describe("FieldSelect", () => {
  it("shows the placeholder while nothing is chosen", () => {
    const html = renderToStaticMarkup(
      createElement(FieldSelect, { id: "from", value: "", onValueChange: noop, options, placeholder: "เลือกต้นทาง" }),
    );
    expect(html).toContain("เลือกต้นทาง");
  });

  it("keeps a required select required inside a form", () => {
    const html = renderToStaticMarkup(
      createElement(
        "form",
        null,
        createElement(FieldSelect, { id: "from", required: true, value: "", onValueChange: noop, options, placeholder: "เลือกต้นทาง" }),
      ),
    );
    expect(html).toMatch(/required/);
  });
});
