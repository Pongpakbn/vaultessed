import { describe, expect, it } from "vitest";

import { toCsv } from "./csv";

const BOM = String.fromCharCode(0xfeff);

describe("toCsv", () => {
  it("starts with a BOM and ends every record with CRLF", () => {
    const csv = toCsv(["วันที่", "จำนวนเงิน"], [["2026-10-01", 120]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe(`${BOM}วันที่,จำนวนเงิน\r\n2026-10-01,120\r\n`);
  });

  it("quotes fields holding a comma, quote or line break and doubles inner quotes", () => {
    const csv = toCsv(["a", "b", "c"], [["ข้าว, ไข่", 'ร้าน "ป้า"', "บรรทัด1\nบรรทัด2"]]);
    expect(csv.split("\r\n")[1]).toBe(
      '"ข้าว, ไข่","ร้าน ""ป้า""","บรรทัด1\nบรรทัด2"'
    );
  });

  it("neutralizes text that a spreadsheet would run as a formula", () => {
    const csv = toCsv(["x"], [["=HYPERLINK(\"http://x\")"], ["+1"], ["-2"], ["@SUM(A1)"], ["\tcmd"]]);
    const lines = csv.slice(1).split("\r\n");
    expect(lines.slice(1, 6)).toEqual([
      `"'=HYPERLINK(""http://x"")"`,
      "'+1",
      "'-2",
      "'@SUM(A1)",
      "'\tcmd",
    ]);
  });

  it("writes numbers raw, negatives included", () => {
    expect(toCsv(["n"], [[-45.5]]).split("\r\n")[1]).toBe("-45.5");
  });
});
