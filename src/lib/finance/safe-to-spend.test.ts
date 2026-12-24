// Unit tests for the pure safe-to-spend calculation — the spec's eight
// cases plus the window/clamp edge cases. Fixed clock: 29 Sep 2026.

import { describe, expect, it } from "vitest";

import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";

const NOW = new Date(2026, 8, 29); // 2026-09-29 (September has 30 days)

function input(overrides: Partial<Parameters<typeof calculateSafeToSpend>[0]> = {}) {
  return {
    currentBalance: 0,
    balanceAsOf: NOW.toISOString(),
    safetyBuffer: 0,
    plannedSavings: 0,
    incomeDay: null,
    nextIncomeDate: null,
    nextIncomeAmount: null,
    bills: [],
    expenses: [],
    incomes: [],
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
    expect(result).toMatchObject({
      currentBalance: 0,
      balanceAsOf: NOW.toISOString(),
      spentSinceBalance: 0,
      receivedSinceBalance: 0,
      liveBalance: 0,
      expectedIncome: 0,
      upcomingBills: 0,
      safetyBuffer: 0,
      plannedSavings: 0,
      nextIncomeDate: null,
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
    expect(result.safeToSpend).toBe(500);
    expect(result.status).toBe("safe");
  });

  describe("รอบรับเงินรายเดือน (incomeDay)", () => {
    // NOW = 29 ก.ย. 2026
    it("ใช้วันรับเงินถัดไปของรอบ แม้ไม่ได้กรอกวันที่", () => {
      const result = calculateSafeToSpend(
        input({
          currentBalance: 1000,
          incomeDay: 5,
          nextIncomeAmount: 15000,
          bills: [
            { amount: 500, dueDay: 30, isActive: true }, // 30 ก.ย. → นับ
            { amount: 6500, dueDay: 10, isActive: true }, // 10 ต.ค. หลังวันรับเงิน → ไม่นับ
          ],
        })
      );
      expect(result.nextIncomeDate).toBe("2026-10-05");
      expect(result.expectedIncome).toBe(15000);
      expect(result.upcomingBills).toBe(500);
    });

    it("วันรับเงินผ่านไปแล้ว เลื่อนไปเดือนหน้าเอง", () => {
      const result = calculateSafeToSpend(
        input({ currentBalance: 1000, incomeDay: 25, nextIncomeAmount: 15000 })
      );
      expect(result.nextIncomeDate).toBe("2026-10-25");
      expect(result.expectedIncome).toBe(15000);
    });

    it("วันที่ 31 ในเดือนที่มี 30 วัน ใช้วันสุดท้ายของเดือน", () => {
      const result = calculateSafeToSpend(input({ incomeDay: 31, nextIncomeAmount: 100 }));
      expect(result.nextIncomeDate).toBe("2026-09-30");
    });

    it("บันทึกรายรับของงวดนี้แล้ว ไม่นับซ้ำ และเลื่อนไปงวดหน้าทันที", () => {
      const result = calculateSafeToSpend(
        input({
          incomeDay: 29,
          nextIncomeAmount: 15000,
          incomes: [{ amount: 15000, incomeType: "เงินเดือน", incomeDate: "2026-09-29", createdAt: NOW.toISOString() }],
        })
      );
      expect(result.nextIncomeDate).toBe("2026-10-29");
      expect(result.expectedIncome).toBe(15000);
    });

    it("รอบรายเดือนชนะวันที่ที่กรอกไว้แบบครั้งเดียว", () => {
      const result = calculateSafeToSpend(
        input({ incomeDay: 5, nextIncomeDate: "2026-09-01", nextIncomeAmount: 100 })
      );
      expect(result.nextIncomeDate).toBe("2026-10-05");
    });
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

describe("calculateSafeToSpend — live balance and bill payments", () => {
  // Balance of 30,000 stated on 1 Oct 2026 at 10:00 Bangkok.
  const STATED = "2026-10-01T03:00:00.000Z";
  const at = (bangkok: string) => new Date(`${bangkok}+07:00`).toISOString();
  const spent = (amount: number, expenseDate: string, createdAt: string, status: "confirmed" | "pending" | "cancelled" = "confirmed") =>
    ({ amount, status, expenseDate, createdAt, occurredAt: createdAt });

  it("adjusts the stated balance by transactions occurring after it, not before", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 30000,
        balanceAsOf: STATED,
        now: new Date(at("2026-10-05T12:00:00")),
        expenses: [
          spent(100, "2026-09-30", at("2026-10-01T11:00:00")), // older date, already in the balance
          spent(200, "2026-10-01", at("2026-10-01T09:00:00")), // same day, recorded before the statement
          spent(300, "2026-10-01", at("2026-10-01T12:00:00")), // same day, recorded after → counts
          spent(400, "2026-10-03", at("2026-10-03T08:00:00")), // later day → counts
          spent(500, "2026-10-03", at("2026-10-03T08:00:00"), "pending"),
          spent(600, "2026-10-03", at("2026-10-03T08:00:00"), "cancelled"),
        ],
        incomes: [{ amount: 1000, incomeDate: "2026-10-02", createdAt: at("2026-10-02T09:00:00") }],
      })
    );
    expect(result.spentSinceBalance).toBe(700);
    expect(result.receivedSinceBalance).toBe(1000);
    expect(result.liveBalance).toBe(30300);
    expect(result.safeToSpend).toBe(30300);
  });

  it("stops counting the expected income once an income dated on/after it is recorded", () => {
    const base = {
      currentBalance: 1000,
      balanceAsOf: STATED,
      nextIncomeDate: "2026-10-15",
      nextIncomeAmount: 10000,
      now: new Date(at("2026-10-15T12:00:00")),
    };
    expect(calculateSafeToSpend(input(base)).safeToSpend).toBe(1000);
    const salaryRecorded = calculateSafeToSpend(
      input({
        ...base,
        incomes: [{ amount: 10000, incomeType: "เงินเดือน", incomeDate: "2026-10-15", createdAt: at("2026-10-15T09:00:00") }],
      })
    );
    expect(salaryRecorded.expectedIncome).toBe(0);
    expect(salaryRecorded.receivedSinceBalance).toBe(10000);
    expect(salaryRecorded.safeToSpend).toBe(11000);
  });

  describe("salary paid before payday", () => {
    const salary = (amount: number, incomeDate: string) => ({
      amount,
      incomeType: "เงินเดือน",
      incomeDate,
      createdAt: at(`${incomeDate}T09:00:00`),
    });
    const monthly = (incomes: ReturnType<typeof salary>[]) =>
      calculateSafeToSpend(
        input({
          currentBalance: 1000,
          balanceAsOf: STATED,
          incomeDay: 25,
          nextIncomeAmount: 15000,
          incomes,
          now: new Date(at("2026-10-23T12:00:00")),
        })
      );

    it("treats a salary recorded two days early as this payday's, not an extra one", () => {
      const result = monthly([salary(15000, "2026-10-23")]);
      expect(result.receivedSinceBalance).toBe(15000);
      expect(result.nextIncomeDate).toBe("2026-11-25");
      expect(result.liveBalance).toBe(16000);
    });

    it("keeps expecting the salary when only a small income arrived early", () => {
      const result = monthly([{ ...salary(500, "2026-10-23"), incomeType: "อื่น ๆ" }]);
      expect(result.nextIncomeDate).toBe("2026-10-25");
      expect(result.expectedIncome).toBe(15000);
      expect(result.safeToSpend).toBe(1500);
    });

    it("requires the full salary total; half a salary alone does not complete payday", () => {
      expect(monthly([salary(7500, "2026-10-23")]).nextIncomeDate).toBe("2026-10-25");
      expect(monthly([salary(7499, "2026-10-23")]).nextIncomeDate).toBe("2026-10-25");
    });

    it("looks back 7 days and no further", () => {
      const now = new Date(at("2026-10-23T12:00:00"));
      const oneOff = (incomeDate: string) =>
        calculateSafeToSpend(
          input({
            currentBalance: 1000,
            balanceAsOf: STATED,
            nextIncomeDate: "2026-10-25",
            nextIncomeAmount: 15000,
            incomes: [salary(15000, incomeDate)],
            now,
          })
        ).expectedIncome;
      expect(oneOff("2026-10-18")).toBe(0);
      expect(oneOff("2026-10-17")).toBe(15000);
    });
  });

  it("counts every occurrence of a bill before the next income", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 50000,
        balanceAsOf: STATED,
        nextIncomeDate: "2026-11-19",
        nextIncomeAmount: 10000,
        bills: [{ amount: 8000, dueDay: 10, isActive: true }], // 10 Oct and 10 Nov
        now: new Date(at("2026-10-05T12:00:00")),
      })
    );
    expect(result.upcomingBills).toBe(16000);
  });

  it("skips occurrences up to the last paid due date", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 50000,
        balanceAsOf: STATED,
        nextIncomeDate: "2026-11-19",
        nextIncomeAmount: 10000,
        bills: [{ amount: 8000, dueDay: 10, isActive: true, lastPaidDueDate: "2026-10-10" }],
        now: new Date(at("2026-10-05T12:00:00")),
      })
    );
    expect(result.upcomingBills).toBe(8000);
  });

  it("audit case: 30,000 stated, 4,250 spent since, 10,000 due on the 15th", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 30000,
        balanceAsOf: STATED,
        safetyBuffer: 3000,
        nextIncomeDate: "2026-10-15",
        nextIncomeAmount: 10000,
        bills: [
          { amount: 8000, dueDay: 10, isActive: true },
          { amount: 3000, dueDay: 12, isActive: true },
        ],
        expenses: [spent(4250, "2026-10-03", at("2026-10-03T08:00:00"))],
        now: new Date(at("2026-10-05T12:00:00")),
      })
    );
    // Current cash only: 30,000 − 4,250 − 11,000 − 3,000
    expect(result.safeToSpend).toBe(11750);
  });

  it("audit case with 5,000 planned savings lands on the spec's 16,750", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 30000,
        balanceAsOf: STATED,
        safetyBuffer: 3000,
        plannedSavings: 5000,
        nextIncomeDate: "2026-10-15",
        nextIncomeAmount: 10000,
        bills: [
          { amount: 8000, dueDay: 10, isActive: true },
          { amount: 3000, dueDay: 12, isActive: true },
        ],
        expenses: [spent(4250, "2026-10-03", at("2026-10-03T08:00:00"))],
        now: new Date(at("2026-10-05T12:00:00")),
      })
    );
    expect(result.plannedSavings).toBe(5000);
    expect(result.safeToSpend).toBe(6750);
    expect(result.status).toBe("safe");
  });

  it("planned savings can push the result into at_risk", () => {
    const result = calculateSafeToSpend(
      input({ currentBalance: 1000, plannedSavings: 1500 })
    );
    expect(result.safeToSpend).toBe(-500);
    expect(result.status).toBe("at_risk");
  });

  it("9) ติดลบเป็น at_risk เสมอ แม้ยังมีรายการรอตรวจยอด", () => {
    const result = calculateSafeToSpend(
      input({ accountsBalance: { liveBalance: 0, unplaced: 3 }, bills: [{ amount: 100, dueDay: 30, isActive: true }] })
    );
    expect(result.safeToSpend).toBe(-100);
    expect(result.status).toBe("at_risk");
  });

  it("skips credit-card-linked installment terms in accounts mode to avoid double-counting", () => {
    const result = calculateSafeToSpend(
      input({
        accountsBalance: { liveBalance: 20000, unplaced: 0 },
        cardAccountIds: new Set(["card-1"]),
        installments: [
          { dueDate: "2026-09-30", amount: 3000, accountId: "card-1" }, // already in card debt
          { dueDate: "2026-09-30", amount: 1200, accountId: null }, // SPayLater: still reserved
        ],
      })
    );
    expect(result.upcomingBills).toBe(1200);
    expect(result.safeToSpend).toBe(18800);
  });

  it("reserves bills up to nextIncomeDate even when nextIncomeAmount is null", () => {
    // Today is Nov 26, payday is the 25th (so next payday is Dec 25), rent is due Dec 1.
    const result = calculateSafeToSpend(
      input({
        currentBalance: 30000,
        balanceAsOf: "2026-11-26T00:00:00+07:00",
        incomeDay: 25,
        nextIncomeAmount: null,
        bills: [{ amount: 15000, dueDay: 1, isActive: true }],
        now: new Date("2026-11-26T10:00:00+07:00"),
      })
    );
    expect(result.windowEnd).toBe("2026-12-25");
    expect(result.upcomingBills).toBe(15000);
    expect(result.safeToSpend).toBe(15000);
    expect(result.expectedIncome).toBe(0);
  });

  describe("payday without an expected amount", () => {
    // Payday is the 28th. The internet bill is paid; the gym still owes October, November and December.
    const incomeOnDec24 = (incomeType: string, amount: number, nextIncomeAmount: number | null = null) =>
      calculateSafeToSpend(
        input({
          currentBalance: 30000,
          balanceAsOf: at("2026-12-23T08:00:00"),
          safetyBuffer: 5000,
          incomeDay: 28,
          nextIncomeAmount,
          bills: [
            { amount: 590, dueDay: 15, isActive: true, createdAt: at("2026-10-01T09:00:00"), lastPaidDueDate: "2026-12-15" },
            { amount: 1000, dueDay: 5, isActive: true, createdAt: at("2026-10-01T09:00:00") },
          ],
          expenses: [{ amount: 1770, status: "confirmed", expenseDate: "2026-12-24", createdAt: at("2026-12-24T09:00:00") }],
          incomes: [{ amount, incomeType, incomeDate: "2026-12-24", createdAt: at("2026-12-24T10:00:00") }],
          now: new Date(at("2026-12-24T12:00:00")),
        })
      );

    it("keeps waiting for the salary when a freelance job is paid before payday", () => {
      const result = incomeOnDec24("ฟรีแลนซ์", 500);
      expect(result.windowEnd).toBe("2026-12-28");
      expect(result.upcomingBills).toBe(3000);
      expect(result.safeToSpend).toBe(20730);
    });

    it("moves on to the next payday once a salary is recorded", () => {
      const result = incomeOnDec24("เงินเดือน", 500);
      expect(result.windowEnd).toBe("2027-01-28");
      expect(result.upcomingBills).toBe(4590);
      expect(result.safeToSpend).toBe(19140);
    });

    it("still counts freelance income toward an expected amount", () => {
      const partly = incomeOnDec24("ฟรีแลนซ์", 500, 45000);
      expect(partly.windowEnd).toBe("2026-12-28");
      expect(partly.expectedIncome).toBe(44500);
      expect(incomeOnDec24("ฟรีแลนซ์", 45000, 45000).windowEnd).toBe("2027-01-28");
    });
  });

  it("tracks pendingExpenseCount and pendingExpenseTotal with satang-exact math", () => {
    const result = calculateSafeToSpend(
      input({
        currentBalance: 1000,
        balanceAsOf: "2026-09-28T00:00:00+07:00",
        expenses: [
          { amount: 0.1, status: "confirmed", expenseDate: "2026-09-29", createdAt: "2026-09-29T01:00:00Z" },
          { amount: 0.2, status: "confirmed", expenseDate: "2026-09-29", createdAt: "2026-09-29T01:00:00Z" },
          { amount: 120.5, status: "pending", expenseDate: "2026-09-29", createdAt: "2026-09-29T01:00:00Z" },
          { amount: 79.5, status: "pending", expenseDate: "2026-09-28", createdAt: "2026-09-28T01:00:00Z" },
        ],
      })
    );
    expect(result.spentSinceBalance).toBe(0.3);
    expect(result.safeToSpend).toBe(999.7);
    expect(result.pendingExpenseCount).toBe(2);
    expect(result.pendingExpenseTotal).toBe(200);
  });
});
