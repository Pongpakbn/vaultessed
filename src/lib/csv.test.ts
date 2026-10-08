import { describe, expect, it } from "vitest";

import { parseCsv, toCsv } from "./csv";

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

  it("round-trips through parseCsv", () => {
    const rows = [["ข้าว, ไข่", 'ร้าน "ป้า"', "หลาย\r\nบรรทัด"]];
    expect(parseCsv(toCsv(["a", "b", "c"], rows))).toEqual({
      headers: ["a", "b", "c"],
      rows,
    });
  });
});

describe("parseCsv", () => {
  it("keeps a quoted comma inside one field", () => {
    expect(parseCsv('date,desc\n2026-10-01,"7-11, สาขา 2"\n').rows).toEqual([
      ["2026-10-01", "7-11, สาขา 2"],
    ]);
  });

  it("reads escaped quotes and line breaks inside quotes", () => {
    expect(parseCsv('a\n"say ""hi""\nthere"').rows).toEqual([['say "hi"\nthere']]);
  });

  it("strips a BOM so the first header matches by name", () => {
    expect(parseCsv(`${BOM}วันที่,ยอด\r\n`).headers).toEqual(["วันที่", "ยอด"]);
  });

  it("handles CRLF and LF and drops blank lines", () => {
    expect(parseCsv("h1,h2\r\n1,2\r\n\r\n3,4\n\n")).toEqual({
      headers: ["h1", "h2"],
      rows: [
        ["1", "2"],
        ["3", "4"],
      ],
    });
  });

  it("keeps empty fields, including a trailing one", () => {
    expect(parseCsv("a,b,c\n1,,\n").rows).toEqual([["1", "", ""]]);
  });

  it("returns an empty table for empty input", () => {
    expect(parseCsv("")).toEqual({ headers: [], rows: [] });
  });
});
