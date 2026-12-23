import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RollingCounter, formatRolling, rollingChars } from "./rolling-counter";

describe("formatRolling", () => {
  it("formats baht with grouping and two decimals", () => {
    expect(formatRolling(1250)).toBe("฿1,250.00");
    expect(formatRolling(0)).toBe("฿0.00");
  });
  it("puts the minus before the symbol, like formatCurrency", () => {
    expect(formatRolling(-31.17)).toBe("−฿31.17");
  });
  it("never shows a negative zero, and only signs a non-zero amount when asked", () => {
    expect(formatRolling(-0.001)).toBe("฿0.00");
    expect(formatRolling(450, { signed: true })).toBe("+฿450.00");
    expect(formatRolling(0, { signed: true })).toBe("฿0.00");
    expect(formatRolling(450)).toBe("฿450.00");
  });
  it("honours decimals and currency", () => {
    expect(formatRolling(1250.6, { decimals: 0 })).toBe("฿1,251");
    expect(formatRolling(10, { currency: "THB " })).toBe("THB 10.00");
  });
});

describe("rollingChars", () => {
  it("rolls only digits; symbols and separators stand still", () => {
    expect(rollingChars("−฿1,2.0")).toEqual([
      { char: "−", digit: null },
      { char: "฿", digit: null },
      { char: "1", digit: 1 },
      { char: ",", digit: null },
      { char: "2", digit: 2 },
      { char: ".", digit: null },
      { char: "0", digit: 0 },
    ]);
  });
});

describe("<RollingCounter>", () => {
  it("gives a screen reader the whole amount once and hides the rolling columns", () => {
    const html = renderToStaticMarkup(createElement(RollingCounter, { value: 1250 }));
    expect(html).toContain('<span class="sr-only">฿1,250.00</span>');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("tabular-nums");
  });
  it("starts every column on 0 when it will roll in on mount", () => {
    const html = renderToStaticMarkup(createElement(RollingCounter, { value: 47, decimals: 0 }));
    expect(html).not.toContain("--digit:4");
    expect(html).toContain("฿47");
  });
  it("points each digit column at its own digit", () => {
    const html = renderToStaticMarkup(createElement(RollingCounter, { value: 47, decimals: 0, intro: false }));
    expect(html).toContain("--digit:4");
    expect(html).toContain("--digit:7");
  });
});
