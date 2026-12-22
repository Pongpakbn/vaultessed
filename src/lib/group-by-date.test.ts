import { describe, expect, it } from "vitest";
import { dateGroupLabel, groupByDate } from "./group-by-date";

type Row = { date: string; amount: number; ok: boolean };
const rows: Row[] = [
  { date: "2026-12-11", amount: 100.1, ok: true },
  { date: "2026-12-11", amount: 50.2, ok: true },
  { date: "2026-12-11", amount: 999, ok: false },
  { date: "2026-12-10", amount: 20, ok: true },
  { date: "2026-12-01", amount: 5, ok: true },
];
const group = () => groupByDate(rows, r => r.date, r => r.amount, r => r.ok, "2026-12-11");

describe("groupByDate", () => {
  it("groups consecutive rows by day and keeps order", () => {
    expect(group().map(g => [g.date, g.rows.length])).toEqual([["2026-12-11", 3], ["2026-12-10", 1], ["2026-12-01", 1]]);
  });
  it("sums only counted rows, without float drift", () => {
    expect(group()[0].subtotal).toBe(150.3);
  });
  it("labels today, yesterday, then the date", () => {
    const labels = group().map(g => g.label);
    expect(labels[0]).toBe("Today");
    expect(labels[1]).toBe("Yesterday");
    expect(labels[2]).not.toMatch(/Today|Yesterday/);
    expect(dateGroupLabel("2026-12-10", "2026-12-11")).toBe("Yesterday");
  });
  it("returns no groups for no rows", () => {
    expect(groupByDate([], () => "", () => 0)).toEqual([]);
  });
});
