import { describe, expect, it } from "vitest";
import { selectParser } from "./parsers";
import { scbParser } from "./scb";
import { BANKS, type StatementPage, type StatementParser } from "./types";

const page = (...lines: string[]): StatementPage => ({ number: 1, items: lines.map((text, index) => ({ text, x: 10, y: 800 - index * 12, width: 100 })) });
const fake = (bank: string, word: string): StatementParser => ({ bank: bank as StatementParser["bank"], kind: "deposit", detect: pages => pages.some(p => p.items.some(i => i.text.includes(word))), parse: () => { throw new Error("not used"); } });

describe("selectParser", () => {
  it("picks SCB from the header text", () => {
    expect(selectParser([page("Siam Commercial Bank", "Statement")]).bank).toBe("SCB");
    expect(selectParser([page("ธนาคารไทยพาณิชย์")]).bank).toBe("SCB");
  });
  it("says the bank is not supported when no parser matches", () => {
    expect(() => selectParser([page("Some Other Bank")])).toThrow("Statements from this bank are not supported yet");
  });
  it("treats a document two parsers claim as unsupported rather than guessing", () => {
    expect(() => selectParser([page("ALPHA BETA")], [fake("SCB", "ALPHA"), fake("SCB", "BETA")])).toThrow("not supported yet");
    expect(selectParser([page("ALPHA only")], [fake("SCB", "ALPHA"), fake("SCB", "BETA")]).bank).toBe("SCB");
  });
  it("explains an unreadable file before asking which bank it is from", () => {
    expect(() => selectParser([{ number: 1, items: [] }])).toThrow("no readable text");
  });
  it("reads the bank from the text, never from a file name", () => {
    expect(scbParser.detect([page("account.pdf")])).toBe(false);
  });
});

describe("bank table", () => {
  it("keeps SCB's stored source and id prefix so earlier imports are still recognised", () => {
    expect(BANKS.SCB).toEqual({ source: "import_scb", label: "SCB", idPrefix: "scb-statement" });
  });
});
