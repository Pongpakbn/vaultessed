import { describe, expect, it } from "vitest";

import { formatBillSchedule, formatDueIn } from "./format";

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
