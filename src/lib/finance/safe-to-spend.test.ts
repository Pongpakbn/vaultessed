// Unit tests for the pure safe-to-spend calculation — the spec's eight
// cases plus the window/clamp edge cases. Fixed clock: 29 Sep 2026.

import { describe, expect, it } from "vitest";

import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";

const NOW = new Date(2026, 8, 29); // 2026-09-29 (September has 30 days)

function input(overrides: Partial<Parameters<typeof calculateSafeToSpend>[0]> = {}) {
  return {
    currentBalance: 0,
    safetyBuffer: 0,
    nextIncomeDate: null,
    nextIncomeAmount: null,
    bills: [],
    now: NOW,
    ...overrides,
  };
}

describe("calculateSafeToSpend", () => {
  it("00:30 กทม. ขึ้นวันที่ 1 แล้ว (UTC ยังเมื่อวาน) — หน้าต่างคือสิ้นเดือนใหม่", () => {
    // UTC hosts (Vercel) still sit on Mar 31 at 17:30Z; the financial
    // window must already be APRIL, or every April bill falls out and
    // safe-to-spend is overstated by the whole month.
    const result = calculateSafeToSpend(
      input({
        currentBalance: 5000,
        bills: [{ amount: 800, dueDay: 5, isActive: true }],
        now: new Date("2026-04-01T00:30:00+07:00"),
      })
    );
    expect(result.upcomingBills).toBe(800);
    expect(result.safeToSpend).toBe(4200);
  });

  it("1) ไม่มีรายรับถัดไป — expectedIncome = 0, หน้าต่างคือสิ้นเดือนนี้", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 5000,
        nextIncomeDate: null,
        nextIncomeAmount: null,
        bills: [
          { amount: 500, dueDay: 30, isActive: true }, // 30 ก.ย. อยู่ในหน้าต่าง
        ],
      })
    );
    expect(result.expectedIncome).toBe(0);
    expect(result.upcomingBills).toBe(500);
    expect(result.safeToSpend).toBe(4500);
    expect(result.status).toBe("safe");
  });

  it("2) ไม่มีบิล — upcomingBills = 0", () => {
    const result = calculateSafeToSpend(
      input({ currentBalance: 3000, bills: [] })
    );
    expect(result.upcomingBills).toBe(0);
    expect(result.safeToSpend).toBe(3000);
    expect(result.status).toBe("safe");
  });

  it("3) มีบิลมากกว่ายอดเงิน — safeToSpend เป็นลบ และ at_risk", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        bills: [
          { amount: 6500, dueDay: 30, isActive: true }, // ค่าเช่าถึงกำหนด 30 ก.ย.
        ],
      })
    );
    expect(result.upcomingBills).toBe(6500);
    expect(result.safeToSpend).toBe(-5500); // แสดงค่าติดลบตาม design
    expect(result.status).toBe("at_risk");
  });

  it("4) safe_to_spend เป็นลบ (ขาดส่วนของเงินสำรอง) — at_risk เช่นกัน", () => {
    const result = calculateSafeToSpend(
      input({ currentBalance: 100, safetyBuffer: 500 })
    );
    expect(result.safeToSpend).toBe(-400);
    expect(result.status).toBe("at_risk");
  });

  it("5) มี safety buffer — หักออกจากยอด และกำหนดเพดานโซน caution", () => {
    // เหลือเท่ากับ buffer พอดี → caution (0 ≤ safeToSpend ≤ buffer)
    const atEdge = calculateSafeToSpend(
      input({ currentBalance: 2000, safetyBuffer: 1500 })
    );
    expect(atEdge.safeToSpend).toBe(500);
    expect(atEdge.status).toBe("caution");

    // safeToSpend เท่ากับ buffer พอดี ยังนับเป็น caution (ช่วง [0, buffer])
    const above = calculateSafeToSpend(
      input({ currentBalance: 2000, safetyBuffer: 1000 })
    );
    expect(above.safeToSpend).toBe(1000);
    expect(above.status).toBe("caution");

    const clearlySafe = calculateSafeToSpend(
      input({ currentBalance: 3000, safetyBuffer: 1000 })
    );
    expect(clearlySafe.safeToSpend).toBe(2000);
    expect(clearlySafe.status).toBe("safe");
  });

  it("6) ข้อมูลว่างทั้งหมด — ทุกค่าเป็น 0 และไม่ crash", () => {
    const result = calculateSafeToSpend(input());
    expect(result).toEqual({
      currentBalance: 0,
      expectedIncome: 0,
      upcomingBills: 0,
      safetyBuffer: 0,
      safeToSpend: 0,
      status: "caution", // 0 อยู่ในช่วง [0, buffer=0]
    });
  });

  it("7) จำนวนเงินเป็นศูนย์ — ยอด 0 บิล 0 บัฟเฟอร์ 0 = 0 (caution)", () => {
    const result = calculateSafeToSpend(
      input({ currentBalance: 0, safetyBuffer: 0 })
    );
    expect(result.safeToSpend).toBe(0);
    expect(result.status).toBe("caution");
  });

  it("8) สถานะครบสามแบบ: safe / caution / at_risk", () => {
    const safe = calculateSafeToSpend(
      input({ currentBalance: 10000, safetyBuffer: 1000 })
    );
    expect(safe.status).toBe("safe");

    const caution = calculateSafeToSpend(
      input({ currentBalance: 1500, safetyBuffer: 1000 })
    );
    expect(caution.safeToSpend).toBe(500);
    expect(caution.status).toBe("caution");

    const atRisk = calculateSafeToSpend(input({ currentBalance: 0 }));
    expect(atRisk.safeToSpend).toBe(0);
    expect(atRisk.status).toBe("caution");

    const negative = calculateSafeToSpend(
      input({ currentBalance: 0, bills: [{ amount: 100, dueDay: 30, isActive: true }] })
    );
    expect(negative.safeToSpend).toBe(-100);
    expect(negative.status).toBe("at_risk");
  });

  it("รายรับถัดไปที่วันที่ยังไม่มาถึง — ถูกนับ และบิลหลังวันรายรับไม่นับ", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        nextIncomeDate: "2026-10-05",
        nextIncomeAmount: 15000,
        bills: [
          { amount: 500, dueDay: 30, isActive: true }, // 30 ก.ย. ≤ 5 ต.ค. → นับ
          { amount: 6500, dueDay: 10, isActive: true }, // 10 ต.ค. > 5 ต.ค. → ไม่นับ
        ],
      })
    );
    expect(result.expectedIncome).toBe(15000);
    expect(result.upcomingBills).toBe(500);
    expect(result.safeToSpend).toBe(15500);
    expect(result.status).toBe("safe");
  });

  it("วันรายรับถัดไปผ่านมาแล้ว — ไม่นับรายรับ และหน้าต่างกลับเป็นสิ้นเดือน", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        nextIncomeDate: "2026-09-28", // เมื่อวาน
        nextIncomeAmount: 15000,
      })
    );
    expect(result.expectedIncome).toBe(0);
  });

  it("บิลที่ปิดใช้งาน (isActive = false) ไม่ถูกนับ", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        bills: [
          { amount: 6500, dueDay: 30, isActive: false },
          { amount: 200, dueDay: 30, isActive: true },
        ],
      })
    );
    expect(result.upcomingBills).toBe(200);
  });

  it("due_day 31 ในเดือนที่มี 30 วัน — clamp เป็นวันที่ 30 แล้วนับในหน้าต่าง", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        bills: [{ amount: 419, dueDay: 31, isActive: true }], // → 30 ก.ย.
      })
    );
    expect(result.upcomingBills).toBe(419);
  });

  it("บิลที่ครบกำหนดวันนี้ — นับด้วย (ขอบเขต [วันนี้, สิ้นหน้าต่าง])", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        bills: [{ amount: 300, dueDay: 29, isActive: true }], // วันนี้
      })
    );
    expect(result.upcomingBills).toBe(300);
  });
});
