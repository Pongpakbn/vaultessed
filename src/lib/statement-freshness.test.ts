import { describe, expect, it } from "vitest";
import { isStatementStale, statementAgeDays } from "./statement-freshness";

describe("statement freshness", () => {
  it("counts whole days, and never goes below zero", () => {
    expect(statementAgeDays("2026-12-10", "2026-12-17")).toBe(7);
    expect(statementAgeDays("2026-12-17", "2026-12-17")).toBe(0);
    expect(statementAgeDays("2026-12-20", "2026-12-17")).toBe(0);
  });

  it("is stale only after more than 7 days", () => {
    expect(isStatementStale("2026-12-10", "2026-12-17")).toBe(false);
    expect(isStatementStale("2026-12-09", "2026-12-17")).toBe(true);
  });
});
