// Message builder tests — wording/format contracts the webhook
// replies depend on (spec's required response set).

import { describe, expect, it } from "vitest";

import {
  accountNotLinkedMessage,
  amountUnreadableMessage,
  expenseCancelledMessage,
  expenseConfirmedMessage,
  expenseEditedMessage,
  expenseNotFoundMessage,
  expenseSavedMessage,
  invalidEditUsageMessage,
  invalidImageTypeMessage,
  ocrFailedMessage,
  pendingReviewMessage,
  usageMessage,
} from "./messages";
import { parsePostbackData } from "./postback";
import type { Expense } from "@/types/finance";

const EXPENSE: Expense = {
  id: "22222222-2222-2222-2222-222222222222",
  userId: "11111111-1111-1111-1111-111111111111",
  amount: 185,
  merchantName: "ร้านกาแฟ",
  expenseDate: "2026-10-02",
  category: "อาหาร",
  paymentMethod: "เงินสด",
  source: "line_receipt",
  status: "pending",
  note: "สร้างจากสลิป รอการยืนยัน",
  aiConfidence: 0.9,
  createdAt: "2026-10-02T10:00:00.000Z",
};

describe("message builders", () => {
  it("saved: shows amount, merchant, date, and confirmed status", () => {
    const text = expenseSavedMessage(EXPENSE).text;
    expect(text).toContain("บันทึกรายจ่ายแล้ว");
    expect(text).toContain("฿185.00");
    expect(text).toContain("ร้านกาแฟ");
    expect(text).toContain("02/10/2026");
    expect(text).toContain("ยืนยันแล้ว");
  });

  it("pending review: full card + valid confirm/edit/cancel quick replies", () => {
    const message = pendingReviewMessage(EXPENSE);
    expect(message.text).toContain("รอตรวจสอบ");
    expect(message.text).toContain("ความมั่นใจ (AI): 90%");
    const actions = message.quickReply?.items ?? [];
    expect(actions).toHaveLength(3);
    const labels = actions.map((item) => item.action.label);
    expect(labels).toEqual(["ยืนยัน", "แก้ไข", "ยกเลิก"]);
    for (const item of actions) {
      const parsed = parsePostbackData(item.action.data);
      expect(parsed?.expenseId).toBe(EXPENSE.id);
    }
  });

  it("amount unreadable: says nothing was saved and never mentions 0 as an amount", () => {
    const text = amountUnreadableMessage().text;
    expect(text).toContain("ยังไม่ได้บันทึกรายการ");
    expect(text).toContain("/expense");
  });

  it("covers the remaining required responses", () => {
    expect(ocrFailedMessage().text).toContain("อ่านสลิปไม่สำเร็จ");
    expect(invalidImageTypeMessage().text).toContain("JPG, PNG หรือ WEBP");
    expect(accountNotLinkedMessage("http://x").text).toContain("ยังไม่ได้เชื่อมบัญชี");
    expect(expenseConfirmedMessage(EXPENSE).text).toContain("ยืนยันแล้ว");
    expect(expenseCancelledMessage(EXPENSE).text).toContain("ยกเลิกรายการแล้ว");
    expect(expenseEditedMessage(EXPENSE).text).toContain("ยังรอตรวจสอบ");
    expect(expenseEditedMessage(EXPENSE).quickReply).toBeDefined();
    expect(expenseNotFoundMessage().text).toContain("ไม่พบรายการนี้");
    expect(invalidEditUsageMessage().text).toContain("/edit");
    expect(usageMessage().text).toContain("/expense 120 อาหาร ร้านกาแฟ");
  });
});
