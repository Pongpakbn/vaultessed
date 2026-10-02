// Tests for the pure builders/parsers of the receipt-review feature.
// The interaction flows run end-to-end against real Discord.

import { describe, expect, it } from "vitest";

import {
  buildCancelledContent,
  buildConfirmedContent,
  buildReviewComponents,
  buildReviewContent,
  parseReviewCustomId,
  REVIEW_CUSTOM_ID_PREFIX,
  reviewErrorReply,
} from "./receipt-review";
import { PendingExpenseError } from "../services/pending-expense-service";
import type { Expense } from "../types/finance";

const EXPENSE_ID = "11111111-1111-4111-8111-111111111111";

const EXPENSE: Expense = {
  id: EXPENSE_ID,
  userId: "profile-uuid-1",
  amount: 185,
  merchantName: "7-Eleven",
  expenseDate: "2026-10-01",
  category: "อาหาร",
  paymentMethod: "เงินสด",
  source: "discord_receipt",
  status: "pending",
  note: "สร้างจากสลิป รอการยืนยัน",
  aiConfidence: 0.92,
  createdAt: "2026-10-02T10:00:00.000Z",
  updatedAt: "2026-10-02T10:00:00.000Z",
};

// ---------- parseReviewCustomId ----------

describe("parseReviewCustomId", () => {
  it("parses all three actions with the expense id", () => {
    for (const action of ["confirm", "edit", "cancel"] as const) {
      expect(
        parseReviewCustomId(`${REVIEW_CUSTOM_ID_PREFIX}:${action}:${EXPENSE_ID}`)
      ).toEqual({ action, expenseId: EXPENSE_ID });
    }
  });

  it("rejects foreign or malformed custom ids", () => {
    for (const bad of [
      null,
      "",
      "other:confirm:x",
      `${REVIEW_CUSTOM_ID_PREFIX}:destroy:${EXPENSE_ID}`,
      `${REVIEW_CUSTOM_ID_PREFIX}:confirm`,
      `${REVIEW_CUSTOM_ID_PREFIX}:confirm:${EXPENSE_ID}:extra`,
    ]) {
      expect(parseReviewCustomId(bad)).toBeNull();
    }
  });
});

// ---------- card builders ----------

describe("buildReviewContent", () => {
  it("shows every spec'd field with the pending status", () => {
    expect(buildReviewContent(EXPENSE)).toBe(
      [
        "📄 รายการจากสลิป — รอตรวจสอบ",
        "",
        "ร้านค้า: 7-Eleven",
        "จำนวนเงิน: ฿185.00",
        "วันที่: 01/10/2026",
        "หมวดหมู่: อาหาร",
        "วิธีชำระเงิน: เงินสด",
        "ความมั่นใจ (AI): 92%",
        "สถานะ: รอตรวจสอบ",
        "",
        "กดปุ่มด้านล่างเพื่อยืนยัน แก้ไข หรือยกเลิกรายการนี้",
      ].join("\n")
    );
  });

  it("uses '-' for missing merchant/payment", () => {
    const content = buildReviewContent({
      ...EXPENSE,
      merchantName: null,
      paymentMethod: null,
    });
    expect(content).toContain("ร้านค้า: -");
    expect(content).toContain("วิธีชำระเงิน: -");
  });
});

describe("buildReviewComponents", () => {
  it("emits confirm/edit/cancel buttons carrying the expense id", () => {
    const row = buildReviewComponents(EXPENSE_ID)[0];
    const buttons = row.toJSON().components as { custom_id: string; label?: string }[];
    expect(buttons.map((b) => b.custom_id)).toEqual([
      `${REVIEW_CUSTOM_ID_PREFIX}:confirm:${EXPENSE_ID}`,
      `${REVIEW_CUSTOM_ID_PREFIX}:edit:${EXPENSE_ID}`,
      `${REVIEW_CUSTOM_ID_PREFIX}:cancel:${EXPENSE_ID}`,
    ]);
  });
});

describe("final cards", () => {
  it("confirmed card matches the spec response", () => {
    expect(buildConfirmedContent(EXPENSE)).toBe(
      [
        "บันทึกรายจ่ายแล้ว",
        "",
        "ร้านค้า: 7-Eleven",
        "จำนวนเงิน: ฿185.00",
        "หมวดหมู่: อาหาร",
        "สถานะ: ยืนยันแล้ว",
      ].join("\n")
    );
  });

  it("cancelled card says it is not counted and is not deleted", () => {
    const content = buildCancelledContent(EXPENSE);
    expect(content).toContain("ยกเลิกรายการแล้ว");
    expect(content).toContain("จะไม่ถูกนับใน Dashboard");
    expect(content).toContain("ไม่ได้ลบ");
    expect(content).toContain("สถานะ: ยกเลิก");
  });
});

// ---------- error replies ----------

describe("reviewErrorReply", () => {
  it("maps every service kind to a short Thai reply", () => {
    const cases: [string, string][] = [
      ["not_linked", "กรุณาเชื่อมบัญชี Discord กับ Dashboard ก่อน"],
      ["not_found", "ไม่พบรายการนี้ (หรือไม่ใช่รายการของคุณ)"],
      ["not_pending", "รายการนี้ถูกดำเนินการไปแล้ว"],
      ["database", "เกิดข้อผิดพลาด โปรดลองอีกครั้ง"],
    ];
    for (const [kind, expected] of cases) {
      expect(
        reviewErrorReply(new PendingExpenseError(kind as never, "detail"))
      ).toBe(expected);
    }
  });

  it("prefixes validation messages and hides unknown errors", () => {
    expect(
      reviewErrorReply(
        new PendingExpenseError("invalid_input", "จำนวนเงินต้องมากกว่า 0")
      )
    ).toBe("ข้อมูลไม่ถูกต้อง: จำนวนเงินต้องมากกว่า 0");
    expect(reviewErrorReply(new Error("secret stack"))).toBe(
      "เกิดข้อผิดพลาด โปรดลองอีกครั้ง"
    );
  });
});
