import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { CashFlowChart } from "./CashFlowChart";

it("names the dates it covers and does not claim a payday cycle starts on the 1st", () => {
  const html = renderToStaticMarkup(createElement(CashFlowChart, { data: [], anchored: false, periodLabel: "25 Nov – 24 Dec 2026" }));
  expect(html).toContain("Cumulative net cash flow · 25 Nov – 24 Dec 2026");
  expect(html).toContain("Starts from 0 on the first day shown");
  expect(html).not.toContain("the 1st");
});
