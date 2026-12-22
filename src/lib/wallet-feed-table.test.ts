import { describe, expect, it } from "vitest";
import { applyFeedView, monthOptions } from "./wallet-feed-table";
import type { AccountFeedEntry } from "./wallet";

const row = (id: string, date: string, label: string, amount: number, direction: "in" | "out", transfer = false): AccountFeedEntry => ({ id, date, label, amount, direction, transfer });
const rows = [
  row("1", "2026-12-15", "Netflix", 419, "out"),
  row("2", "2026-12-10", "เงินเดือน", 50000, "in"),
  row("3", "2026-11-30", "โอนไป KBANK", 3000, "out", true),
];
const all = { type: "", month: "" } as const;
const newest = { column: "date", direction: "desc" } as const;

describe("wallet feed table", () => {
  it("searches the label, type and amount", () => {
    expect(applyFeedView(rows, "netflix", all, newest).map(r => r.id)).toEqual(["1"]);
    expect(applyFeedView(rows, "Transfer", all, newest).map(r => r.id)).toEqual(["3"]);
    expect(applyFeedView(rows, "50000", all, newest).map(r => r.id)).toEqual(["2"]);
  });
  it("combines column filters", () => {
    expect(applyFeedView(rows, "", { type: "Expenses", month: "2026-12" }, newest).map(r => r.id)).toEqual(["1"]);
  });
  it("sorts amount from money in to money out, and text by Thai collation", () => {
    expect(applyFeedView(rows, "", all, { column: "amount", direction: "desc" }).map(r => r.id)).toEqual(["2", "1", "3"]);
    expect(applyFeedView(rows, "", all, { column: "label", direction: "asc" }).map(r => r.id)).toEqual(["2", "3", "1"]);
  });
  it("sorts by date both ways", () => {
    expect(applyFeedView(rows, "", all, { column: "date", direction: "asc" }).map(r => r.id)).toEqual(["3", "2", "1"]);
  });
  it("builds month options from the rows, newest first", () => {
    expect(monthOptions(rows).map(o => o.value)).toEqual(["2026-12", "2026-11"]);
  });
});
