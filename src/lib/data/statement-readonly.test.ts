import { describe, expect, it } from "vitest";
import { isStatementRecord } from "@/lib/statement-record";

// Editing an imported statement row is refused by the API (src/server/__tests__/transactions.test.ts) and by the
// database guard (migration 031); this only keeps the shared classifier honest.
describe("statement record classifier", () => {
  it("recognises importer rows and the first importer's rows", () => {
    expect(isStatementRecord({ source: "import_scb", id: "aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaaa", note: null })).toBe(true);
    expect(isStatementRecord({ source: "web", id: "aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaaa", note: "SCB Statement · Test" })).toBe(true);
  });
  it("does not classify a normal manually entered note as a statement", () => {
    expect(isStatementRecord({ source: "web", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", note: "SCB Statement · Test" })).toBe(false);
  });
});
