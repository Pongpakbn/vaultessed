import { describe, expect, it } from "vitest";

import { nextSort, sortRows } from "@/lib/table-sort";

type Column = "date" | "name" | "amount";
const values = { date: (r: { d: string }) => r.d, name: (r: { n: string }) => r.n, amount: (r: { a: number }) => r.a };

describe("nextSort", () => {
  it("starts date and amount descending, text ascending", () => {
    expect(nextSort({ column: "name", direction: "asc" }, "amount")).toEqual({ column: "amount", direction: "desc" });
    expect(nextSort({ column: "date", direction: "desc" }, "name")).toEqual({ column: "name", direction: "asc" });
  });
  it("flips the direction when the same column is pressed again", () => {
    expect(nextSort({ column: "amount", direction: "desc" }, "amount")).toEqual({ column: "amount", direction: "asc" });
  });
});

describe("sortRows", () => {
  const rows = [{ d: "2026-12-02", n: "ข", a: 5 }, { d: "2026-12-01", n: "ก", a: 20 }, { d: "2026-12-03", n: "ก", a: 20 }];
  const sort = (column: Column, direction: "asc" | "desc") => sortRows(rows, { column, direction }, values as never);

  it("compares numbers as numbers, not text", () => {
    expect(sort("amount", "asc").map(r => r.a)).toEqual([5, 20, 20]);
  });
  it("sorts Thai text and keeps the incoming order for ties", () => {
    expect(sort("name", "asc").map(r => r.d)).toEqual(["2026-12-01", "2026-12-03", "2026-12-02"]);
  });
  it("does not change the input array", () => {
    sort("amount", "desc");
    expect(rows[0].a).toBe(5);
  });
});
