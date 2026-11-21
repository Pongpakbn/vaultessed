import { describe, expect, it } from "vitest";
import { shiftDemoDate } from "@/lib/mock-data";

describe("shiftDemoDate", () => {
  it("moves the anchor month onto the current month", () => {
    expect(shiftDemoDate("2026-09-05", "2026-11-21")).toBe("2026-11-05");
    expect(shiftDemoDate("2026-08-28", "2026-11-21")).toBe("2026-10-28");
  });
  it("never dates a demo row after today", () => {
    expect(shiftDemoDate("2026-09-23", "2026-11-21")).toBe("2026-11-21");
  });
  it("keeps the time part and crosses years", () => {
    expect(shiftDemoDate("2026-09-01T10:00:00", "2027-02-14")).toBe("2027-02-01T10:00:00");
    expect(shiftDemoDate("2026-08-31", "2027-03-31")).toBe("2027-02-28");
  });
});

import { monthlySeries } from "@/lib/finance-calc";
import type { Income } from "@/types/finance";

describe("monthlySeries", () => {
  it("fills months with no rows between the first and last month", () => {
    const income = (incomeDate: string) => ({ id: incomeDate, userId: "u", amount: 100, incomeDate, incomeType: "เงินเดือน", source: null, note: null, createdAt: incomeDate }) as unknown as Income;
    const keys = monthlySeries([income("2026-11-01"), income("2026-08-01")], []).map(p => p.monthKey);
    expect(keys).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
  });
});
