import { describe, expect, it } from "vitest";

import { formatThaiDate, isRealIsoDate, todayInBangkok } from "./dates";

describe("todayInBangkok", () => {
  it("returns the Bangkok calendar day when UTC is still yesterday", () => {
    // 17:30 UTC on Sep 28 → 00:30 Bangkok on Sep 29.
    expect(todayInBangkok(new Date("2026-09-28T17:30:00Z"))).toBe(
      "2026-09-29"
    );
  });

  it("returns the same day before Bangkok midnight", () => {
    // 16:59 UTC on Sep 28 → 23:59 Bangkok on Sep 28.
    expect(todayInBangkok(new Date("2026-09-28T16:59:59Z"))).toBe(
      "2026-09-28"
    );
  });

  it("formats as YYYY-MM-DD with zero-padded parts", () => {
    expect(todayInBangkok(new Date("2026-01-02T05:00:00Z"))).toBe(
      "2026-01-02"
    );
  });
});

describe("isRealIsoDate", () => {
  it.each([
    ["2026-09-29", true],
    ["2026-02-28", true],
    ["2024-02-29", true], // leap year
    ["2026-12-31", true],
    ["2026-2-9", false], // not zero-padded
    ["29/09/2026", false],
    ["2026-02-30", false], // fake calendar date
    ["2026-13-01", false],
    ["2023-02-29", false], // non-leap Feb 29
    ["20260929", false],
    ["", false],
  ])("%s → %s", (value, expected) => {
    expect(isRealIsoDate(value)).toBe(expected);
  });
});

describe("formatThaiDate", () => {
  it("formats YYYY-MM-DD as DD/MM/YYYY", () => {
    expect(formatThaiDate("2026-09-29")).toBe("29/09/2026");
  });
});
