import { describe, expect, it } from "vitest";

import {
  formatBillSchedule,
  formatCurrency,
  formatDueIn,
  formatMonthChange,
  monthChangeDirection,
  formatSourceLabel,
  spokenAmount,
} from "./format";

describe("formatMonthChange", () => {
  it("prints a signed whole percent against the month before", () => {
    expect(formatMonthChange(0.124)).toBe("+12% เทียบกับเดือนที่แล้ว");
    expect(formatMonthChange(-0.5)).toBe("−50% เทียบกับเดือนที่แล้ว");
    expect(formatMonthChange(14)).toBe("+1,400% เทียบกับเดือนที่แล้ว");
  });

  it("never prints 0% or a percentage of nothing", () => {
    expect(formatMonthChange(0)).toBe("เท่ากับเดือนที่แล้ว");
    expect(formatMonthChange(0.004)).toBe("เท่ากับเดือนที่แล้ว");
    expect(formatMonthChange(null)).toBe("เดือนที่แล้วไม่มียอดให้เทียบ");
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
    expect(formatSourceLabel("import_csv")).toBe("นำเข้า CSV");
    expect(formatSourceLabel("line_text")).toBe("LINE (ข้อความ)");
    expect(formatSourceLabel("toString")).toBe("toString");
    expect(formatSourceLabel("bank_api")).toBe("bank_api");
  });
});

describe("spokenAmount", () => {
  it("reads the sign as a word and the currency as บาท", () => {
    expect(spokenAmount("−", 120)).toBe("ลบ 120 บาท");
    expect(spokenAmount("+", 1250.5)).toBe("บวก 1,250.5 บาท");
    expect(spokenAmount("", 99.99)).toBe("99.99 บาท");
  });

  it("reads an unsigned negative amount as ลบ without a doubled minus", () => {
    expect(spokenAmount("", -500)).toBe("ลบ 500 บาท");
  });
});

describe("formatDueIn", () => {
  it("says overdue, today, tomorrow or days left", () => {
    expect(formatDueIn(-3)).toBe("เลยกำหนด 3 วัน");
    expect(formatDueIn(0)).toBe("ครบกำหนดวันนี้");
    expect(formatDueIn(1)).toBe("พรุ่งนี้");
    expect(formatDueIn(5)).toBe("อีก 5 วัน");
  });
});

describe("formatBillSchedule", () => {
  it("names each frequency in Thai", () => {
    expect(formatBillSchedule({ frequency: "monthly", dueDay: 5, dueMonth: null })).toBe("วันที่ 5 ของทุกเดือน");
    expect(formatBillSchedule({ frequency: "weekly", dueDay: 1, dueMonth: null })).toBe("ทุกวันจันทร์");
    expect(formatBillSchedule({ frequency: "weekly", dueDay: 7, dueMonth: null })).toBe("ทุกวันอาทิตย์");
    expect(formatBillSchedule({ frequency: "yearly", dueDay: 29, dueMonth: 2 })).toBe("ทุกปี วันที่ 29 กุมภาพันธ์");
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
