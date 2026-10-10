import { describe, expect, it } from "vitest";

import {
  formatBillSchedule,
  formatDueIn,
  formatSourceLabel,
  spokenAmount,
} from "./format";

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
