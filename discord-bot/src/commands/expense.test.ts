// Tests for the pure helpers of /expense (success reply formatting,
// not-linked message, error mapping). The handler itself is exercised
// end-to-end against real Discord + Supabase, not unit-mocked.

import { describe, expect, it } from "vitest";

import {
  formatExpenseCreatedReply,
  NOT_LINKED_REPLY,
  toUserErrorMessage,
  expenseCommand,
} from "./expense";
import { ExpenseServiceError } from "../services/expense-service";
import type { Expense } from "../types/finance";

const BASE_EXPENSE: Expense = {
  id: "expense-id-1",
  userId: "profile-uuid-1",
  amount: 120,
  merchantName: "ร้านกาแฟ",
  expenseDate: "2026-09-29",
  category: "อาหาร",
  paymentMethod: null,
  source: "discord_text",
  status: "confirmed",
  note: "ลาเต้",
  createdAt: "2026-09-29T10:00:00.000Z",
  updatedAt: "2026-09-29T10:00:00.000Z",
};

describe("formatExpenseCreatedReply", () => {
  it("matches the spec's success reply format", () => {
    expect(formatExpenseCreatedReply(BASE_EXPENSE)).toBe(
      [
        "บันทึกรายจ่ายแล้ว",
        "",
        "ร้านค้า: ร้านกาแฟ",
        "จำนวนเงิน: ฿120.00",
        "หมวดหมู่: อาหาร",
        "วันที่: 29/09/2026",
        "โน้ต: ลาเต้",
      ].join("\n")
    );
  });

  it("shows '-' for a missing merchant and omits an empty note", () => {
    const expense: Expense = {
      ...BASE_EXPENSE,
      merchantName: null,
      note: null,
      amount: 55.5,
    };
    expect(formatExpenseCreatedReply(expense)).toBe(
      [
        "บันทึกรายจ่ายแล้ว",
        "",
        "ร้านค้า: -",
        "จำนวนเงิน: ฿55.50",
        "หมวดหมู่: อาหาร",
        "วันที่: 29/09/2026",
      ].join("\n")
    );
  });
});

describe("NOT_LINKED_REPLY", () => {
  it("points unlinked users to the web's Integrations page", () => {
    expect(NOT_LINKED_REPLY).toBe(
      [
        "ยังไม่ได้เชื่อมบัญชี Discord กับ Dashboard",
        "กรุณาไปที่ Dashboard > Settings > Integrations",
      ].join("\n")
    );
  });
});

describe("toUserErrorMessage", () => {
  it("prefixes validation errors so they read naturally", () => {
    const error = new ExpenseServiceError(
      "invalid_input",
      "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
    expect(toUserErrorMessage(error)).toBe(
      "ข้อมูลไม่ถูกต้อง: จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
  });

  it("hides database failures behind a short generic message", () => {
    const error = new ExpenseServiceError(
      "database",
      "profiles lookup failed: connection refused"
    );
    expect(toUserErrorMessage(error)).not.toContain("connection refused");
    expect(toUserErrorMessage(error)).toBe(
      "บันทึกรายจ่ายไม่สำเร็จ โปรดลองอีกครั้งภายหลัง"
    );
  });

  it("hides unexpected errors behind the same generic message", () => {
    expect(toUserErrorMessage(new Error("secret stack trace"))).toBe(
      "เกิดข้อผิดพลาด โปรดลองอีกครั้ง"
    );
  });
});

describe("expenseCommand definition", () => {
  it("declares the five spec'd options with the right shapes", () => {
    const json = expenseCommand.toJSON();
    expect(json.name).toBe("expense");
    expect(json.options).toMatchObject([
      // 10 = NUMBER (decimals ok) with the min/max guards.
      {
        name: "amount",
        type: 10,
        required: true,
        min_value: 0.01,
        max_value: 10_000_000,
      },
      { name: "category", type: 3, required: true }, // 3 = STRING
      { name: "merchant", type: 3, required: false },
      { name: "note", type: 3, required: false },
      { name: "date", type: 3, required: false },
    ]);
  });

  it("offers every dashboard category as a choice", () => {
    const json = expenseCommand.toJSON() as {
      options: { name: string; choices?: { value: string }[] }[];
    };
    const category = json.options.find((o) => o.name === "category");
    expect(category?.choices?.map((c) => c.value)).toEqual([
      "อาหาร",
      "เดินทาง",
      "ช้อปปิ้ง",
      "บิล",
      "สุขภาพ",
      "บันเทิง",
      "การศึกษา",
      "ที่อยู่อาศัย",
      "อื่น ๆ",
    ]);
  });
});
