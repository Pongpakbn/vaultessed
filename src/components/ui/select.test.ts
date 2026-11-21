import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

describe("Select server render", () => {
  it("shows the chosen item's label before the browser mounts the list", () => {
    const html = renderToStaticMarkup(
      h(Select, { value: "food", onValueChange: () => {} },
        h(SelectTrigger, { "aria-label": "หมวด" }, h(SelectValue)),
        h(SelectContent, null, h(SelectItem, { value: "all" }, "ทุกหมวด"), h(SelectItem, { value: "food" }, "อาหาร"))),
    );
    expect(html).toContain("อาหาร");
    expect(html).not.toContain("ทุกหมวด");
  });
});
