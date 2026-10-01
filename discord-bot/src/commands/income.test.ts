// Tests for the pure helpers of /income (command definition, success
// reply formatting, error mapping). The handler itself is exercised
// end-to-end against real Discord + Supabase, not unit-mocked.

import { describe, expect, it } from "vitest";

import {
  formatIncomeCreatedReply,
  incomeCommand,
  toIncomeUserErrorMessage,
} from "./income";
import { IncomeServiceError } from "../services/income-service";
import type { Income } from "../types/finance";

const BASE_INCOME: Income = {
  id: "income-id-1",
  userId: "profile-uuid-1",
  amount: 45000,
  incomeDate: "2026-10-01",
  incomeType: "เงินเดือน",
  source: "discord_text",
  note: "เงินเดือนเดือนแรก",
  createdAt: "2026-10-01T10:00:00.000Z",
  updatedAt: "2026-10-01T10:00:00.000Z",
};

describe("formatIncomeCreatedReply", () => {
  it("matches the success reply format", () => {
    expect(formatIncomeCreatedReply(BASE_INCOME)).toBe(
      [
        "บันทึกรายรับแล้ว",
        "",
        "ประเภท: เงินเดือน",
        "จำนวนเงิน: ฿45000.00",
        "วันที่: 01/10/2026",
        "โน้ต: เงินเดือนเดือนแรก",
      ].join("\n")
    );
  });

  it("omits the note line when absent", () => {
    const income: Income = { ...BASE_INCOME, note: null, amount: 1500.5 };
    expect(formatIncomeCreatedReply(income)).toBe(
      [
        "บันทึกรายรับแล้ว",
        "",
        "ประเภท: เงินเดือน",
        "จำนวนเงิน: ฿1500.50",
        "วันที่: 01/10/2026",
      ].join("\n")
    );
  });
});

describe("toIncomeUserErrorMessage", () => {
  it("prefixes validation errors so they read naturally", () => {
    const error = new IncomeServiceError(
      "invalid_input",
      "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
    expect(toIncomeUserErrorMessage(error)).toBe(
      "ข้อมูลไม่ถูกต้อง: จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
  });

  it("hides database failures behind a short generic message", () => {
    const error = new IncomeServiceError(
      "database",
      "profiles lookup failed: connection refused"
    );
    expect(toIncomeUserErrorMessage(error)).not.toContain("connection refused");
    expect(toIncomeUserErrorMessage(error)).toBe(
      "บันทึกรายรับไม่สำเร็จ โปรดลองอีกครั้งภายหลัง"
    );
  });

  it("hides unexpected errors behind the same generic message", () => {
    expect(toIncomeUserErrorMessage(new Error("secret stack trace"))).toBe(
      "เกิดข้อผิดพลาด โปรดลองอีกครั้ง"
    );
  });
});

describe("incomeCommand definition", () => {
  it("declares the four spec'd options with the right shapes", () => {
    const json = incomeCommand.toJSON();
    expect(json.name).toBe("income");
    expect(json.options).toMatchObject([
      // 10 = NUMBER with the min/max guards.
      {
        name: "amount",
        type: 10,
        required: true,
        min_value: 0.01,
        max_value: 10_000_000,
      },
      { name: "type", type: 3, required: true }, // 3 = STRING
      { name: "note", type: 3, required: false },
      { name: "date", type: 3, required: false },
    ]);
  });

  it("offers every web income type as a choice", () => {
    const json = incomeCommand.toJSON() as {
      options: { name: string; choices?: { value: string }[] }[];
    };
    const type = json.options.find((o) => o.name === "type");
    expect(type?.choices?.map((c) => c.value)).toEqual([
      "เงินเดือน",
      "โบนัส",
      "ฟรีแลนซ์",
      "ขายของ",
      "ดอกเบี้ย/เงินปันผล",
      "อื่น ๆ",
    ]);
  });
});
