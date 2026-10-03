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

// ---------- Scheduled-notification push builders ----------

import {
  billReminderMessage,
  budgetWarningMessage,
  dailySummaryMessage,
  monthlySummaryMessage,
  pendingReminderMessage,
} from "./messages";
import type { UpcomingBill } from "@/lib/finance-calc";

describe("notification push builders", () => {
  it("daily summary carries the four numbers + dashboard link", () => {
    const text = dailySummaryMessage({
      dateISO: "2026-10-03",
      todayTotal: 425,
      todayCount: 3,
      monthTotal: 12340,
      pendingCount: 2,
      appUrl: "https://fin.example.com/",
    }).text;

    expect(text).toContain("สรุปประจำวัน — 03/10/2026");
    expect(text).toContain("รายจ่ายวันนี้: ฿425.00 (3 รายการ)");
    expect(text).toContain("รายจ่ายเดือนนี้: ฿12,340.00");
    expect(text).toContain("รายการรอตรวจสอบ: 2 รายการ");
    expect(text).toContain("https://fin.example.com");
  });

  it("monthly summary lists income/expense/balance/top category/count", () => {
    const text = monthlySummaryMessage({
      monthKey: "2026-09",
      income: 45000,
      expense: 23400,
      balance: 21600,
      topCategory: { category: "อาหาร", total: 8200 },
      entryCount: 57,
      appUrl: "https://fin.example.com",
    }).text;

    expect(text).toContain("สรุปเดือนก.ย. 2569");
    expect(text).toContain("รายรับ: ฿45,000.00");
    expect(text).toContain("รายจ่าย: ฿23,400.00");
    expect(text).toContain("คงเหลือจากรายการที่บันทึก: ฿21,600.00");
    expect(text).toContain("หมวดหมู่ที่ใช้มากที่สุด: อาหาร (฿8,200.00)");
    expect(text).toContain("จำนวนรายการ: 57 รายการ");
  });

  it("monthly summary without spending shows '-' as the top category", () => {
    const text = monthlySummaryMessage({
      monthKey: "2026-09",
      income: 0,
      expense: 0,
      balance: 0,
      topCategory: null,
      entryCount: 0,
      appUrl: "",
    }).text;

    expect(text).toContain("หมวดหมู่ที่ใช้มากที่สุด: -");
    // No configured URL → the shared hint, never a broken link.
    expect(text).toContain("(ตั้ง NEXT_PUBLIC_APP_URL)");
  });

  const BILL: UpcomingBill = {
    id: "b-1",
    userId: "u-1",
    name: "ค่าไฟ",
    amount: 800,
    dueDay: 6,
    category: "บิล",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    nextDueDate: "2026-10-06",
    daysUntil: 3,
  };

  it("bill reminder names the bill, amount, due date and days left", () => {
    const text = billReminderMessage(BILL, "https://fin.example.com").text;

    expect(text).toContain("ค่าไฟ — ฿800.00");
    expect(text).toContain("ครบกำหนด 06/10/2026 (เหลืออีก 3 วัน)");
    expect(text).toContain("/bills");
  });

  it("bill reminder due today says so", () => {
    const text = billReminderMessage(
      { ...BILL, daysUntil: 0 },
      ""
    ).text;
    expect(text).toContain("ครบกำหนดวันนี้");
  });

  it("budget warning shows near-limit state at 80%+", () => {
    const text = budgetWarningMessage({
      category: "อาหาร",
      budgetAmount: 5000,
      spentAmount: 4300,
      remainingAmount: 700,
      over: false,
      appUrl: "https://fin.example.com",
    }).text;

    expect(text).toContain("งบประมาณหมวด อาหาร");
    expect(text).toContain("งบประมาณ: ฿5,000.00");
    expect(text).toContain("ยอดใช้ไป: ฿4,300.00 (86%)");
    expect(text).toContain("ยอดคงเหลือ: ฿700.00");
    expect(text).toContain("สถานะ: ใกล้เกินงบ");
    expect(text).toContain("/budgets");
  });

  it("budget warning over budget shows the overrun, not a negative remainder", () => {
    const text = budgetWarningMessage({
      category: "เดินทาง",
      budgetAmount: 1000,
      spentAmount: 1300,
      remainingAmount: -300,
      over: true,
      appUrl: "",
    }).text;

    expect(text).toContain("เกินงบไปแล้ว: ฿300.00");
    expect(text).toContain("สถานะ: เกินงบ");
    expect(text).not.toContain("฿-300.00");
  });

  it("pending reminder shows the count and link only (no line items)", () => {
    const text = pendingReminderMessage(2, "https://fin.example.com").text;

    expect(text).toContain("2 รายการ");
    expect(text).toContain("24 ชั่วโมง");
    expect(text).toContain("https://fin.example.com");
  });
});
