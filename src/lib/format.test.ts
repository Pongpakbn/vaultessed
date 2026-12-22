import { describe, expect, it } from "vitest";

import {
  formatBillSchedule,
  formatCurrency,
  formatDueIn,
  formatMonthChange,
  monthChangeDirection,
  formatSourceLabel,
} from "./format";

describe("formatMonthChange", () => {
  it("prints a signed whole percent against the month before", () => {
    expect(formatMonthChange(0.124)).toBe("+12% vs last month");
    expect(formatMonthChange(-0.5)).toBe("−50% vs last month");
    expect(formatMonthChange(14)).toBe("+1,400% vs last month");
  });

  it("never prints 0% or a percentage of nothing", () => {
    expect(formatMonthChange(0)).toBe("Same as last month");
    expect(formatMonthChange(0.004)).toBe("Same as last month");
    expect(formatMonthChange(null)).toBe("Nothing last month to compare with");
  });
});

describe("monthChangeDirection", () => {
  it("follows the rounded percent", () => {
    expect(monthChangeDirection(0.3)).toBe("up");
    expect(monthChangeDirection(-0.3)).toBe("down");
    expect(monthChangeDirection(0.004)).toBe("flat");
    expect(monthChangeDirection(null)).toBeNull();
  });
});

describe("formatSourceLabel", () => {
  it("labels known channels and shows an unknown one as stored", () => {
    expect(formatSourceLabel("import_csv")).toBe("CSV import");
    expect(formatSourceLabel("chat_text")).toBe("Chat (message)");
    expect(formatSourceLabel("toString")).toBe("toString");
    expect(formatSourceLabel("bank_api")).toBe("bank_api");
  });
});

describe("formatDueIn", () => {
  it("says overdue, today, tomorrow or days left", () => {
    expect(formatDueIn(-3)).toBe("3 days overdue");
    expect(formatDueIn(0)).toBe("Due today");
    expect(formatDueIn(1)).toBe("Tomorrow");
    expect(formatDueIn(5)).toBe("In 5 days");
  });
});

describe("formatBillSchedule", () => {
  it("names each frequency in words", () => {
    expect(formatBillSchedule({ frequency: "monthly", dueDay: 5, dueMonth: null })).toBe("Day 5 of each month");
    expect(formatBillSchedule({ frequency: "weekly", dueDay: 1, dueMonth: null })).toBe("Every Monday");
    expect(formatBillSchedule({ frequency: "weekly", dueDay: 7, dueMonth: null })).toBe("Every Sunday");
    expect(formatBillSchedule({ frequency: "yearly", dueDay: 29, dueMonth: 2 })).toBe("Every year on 29 February");
  });
});

describe("formatCurrency", () => {
  it("groups thousands and always shows two decimals", () => {
    expect(formatCurrency(1250)).toBe("฿1,250.00");
    expect(formatCurrency(0)).toBe("฿0.00");
  });

  it("puts the minus before the symbol", () => {
    expect(formatCurrency(-31.17)).toBe("−฿31.17");
    expect(formatCurrency(-1234.5)).toBe("−฿1,234.50");
  });

  it("never shows an amount that rounds to zero as negative", () => {
    expect(formatCurrency(-0)).toBe("฿0.00");
    expect(formatCurrency(-0.001)).toBe("฿0.00");
  });
});
