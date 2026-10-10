// Message builder tests — wording/format contracts the webhook
// replies depend on (spec's required response set).

import { describe, expect, it } from "vitest";
import type { LineMessage } from "./messages";

import {
  accountNotLinkedMessage,
  addExpensePromptMessage,
  addIncomePromptMessage,
  amountUnreadableMessage,
  helpMessage,
  incomeUsageMessage,
  expenseCancelledMessage,
  expenseConfirmedMessage,
  expenseEditedMessage,
  expenseNotFoundMessage,
  expenseSavedMessage,
  invalidEditUsageMessage,
  invalidImageTypeMessage,
  linkInvalidCodeMessage,
  ocrFailedMessage,
  pendingReviewMessage,
  resentReceiptMessage,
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

/** Every string a message would show: every flex text component
 *  flattened (headers, rows, buttons). */
function textsOf(message: LineMessage): string[] {
  const texts: string[] = [message.altText];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node !== "object" || node === null) return;
    const obj = node as Record<string, unknown>;
    if (obj.type === "text" && typeof obj.text === "string") texts.push(obj.text);
    if (obj.type === "button" && obj.action && typeof obj.action === "object") {
      const action = obj.action as { label?: string; uri?: string; text?: string };
      texts.push(String(action.label ?? ""));
      if (action.uri) texts.push(action.uri);
      if (action.text) texts.push(action.text);
    }
    for (const key of ["contents", "header", "body", "footer"]) {
      if (obj[key] !== undefined) walk(obj[key]);
    }
  };
  walk(message.contents);
  return texts;
}

const flat = (message: LineMessage) => textsOf(message).join(" ");

describe("message builders", () => {
  it("saved: shows amount, merchant, date, and confirmed status", () => {
    const text = flat(expenseSavedMessage(EXPENSE));
    expect(text).toContain("บันทึกรายจ่ายแล้ว");
    expect(text).toContain("฿185.00");
    expect(text).toContain("ร้านกาแฟ");
    expect(text).toContain("02/10/2026");
    expect(text).toContain("ยืนยันแล้ว");
  });

  it("pending review: flex card + valid confirm/edit/cancel footer buttons", () => {
    const message = pendingReviewMessage(EXPENSE);
    expect(flat(message)).toContain("รอตรวจสอบ");
    expect(flat(message)).toContain("ความมั่นใจ (AI)");
    expect(flat(message)).toContain("90%");
    if (message.type !== "flex" || message.contents.type !== "bubble") {
      throw new Error("expected a flex bubble");
    }
    const buttons = (message.contents.footer?.contents ?? []).filter(
      (c) => c.type === "button"
    );
    expect(buttons).toHaveLength(3);
    const labels = buttons.map((b) =>
      b.type === "button" && "label" in b.action ? b.action.label : ""
    );
    expect(labels.join(",")).toContain("ยืนยัน");
    expect(labels.join(",")).toContain("แก้ไข");
    expect(labels.join(",")).toContain("ยกเลิก");
    for (const button of buttons) {
      if (button.type !== "button" || button.action.type !== "postback") continue;
      const parsed = parsePostbackData(button.action.data);
      expect(parsed?.expenseId).toBe(EXPENSE.id);
    }
  });

  it("amount unreadable: says nothing was saved and never mentions 0 as an amount", () => {
    const text = flat(amountUnreadableMessage());
    expect(text).toContain("ยังไม่ได้บันทึกรายการ");
    expect(text).toContain("อาหาร 185 ร้านกาแฟ");
  });

  it("no card teaches or offers the removed /expense and /income forms", () => {
    for (const message of [
      usageMessage(),
      helpMessage("https://app.test"),
      addExpensePromptMessage(),
      addIncomePromptMessage(),
      incomeUsageMessage(),
      amountUnreadableMessage(),
      ocrFailedMessage(),
    ]) {
      expect(flat(message)).not.toMatch(/\/(expense|income)\b/);
    }
    expect(flat(addIncomePromptMessage())).toContain("รายรับ 45000 เงินเดือน");
    expect(flat(incomeUsageMessage())).toContain("รายรับ <ยอด> <ประเภท>");
  });

  it("covers the remaining required responses", () => {
    expect(flat(ocrFailedMessage())).toContain("อ่านสลิปไม่สำเร็จ");
    expect(flat(invalidImageTypeMessage())).toContain("JPG, PNG หรือ WEBP");
    expect(flat(accountNotLinkedMessage("http://x"))).toContain("ยังไม่ได้เชื่อมบัญชี");
    expect(flat(expenseConfirmedMessage(EXPENSE))).toContain("ยืนยันแล้ว");
    expect(flat(expenseCancelledMessage(EXPENSE))).toContain("ยกเลิกรายการแล้ว");
    expect(flat(expenseEditedMessage(EXPENSE))).toContain("ยังรอตรวจสอบ");
    expect(flat(expenseNotFoundMessage())).toContain("ไม่พบรายการนี้");
    expect(flat(invalidEditUsageMessage())).toContain("/edit");
    expect(flat(usageMessage())).toContain("อาหาร 120 ร้านกาแฟ");
  });

  it("expense cards label the merchant field ไปยัง", () => {
    for (const message of [
      expenseSavedMessage(EXPENSE),
      expenseConfirmedMessage(EXPENSE),
      expenseCancelledMessage(EXPENSE),
      expenseEditedMessage(EXPENSE),
      pendingReviewMessage(EXPENSE),
      resentReceiptMessage({ ...EXPENSE, status: "confirmed" }),
    ]) {
      const texts = textsOf(message);
      expect(texts).toContain("ไปยัง");
      expect(texts.join(" ")).not.toContain("ร้านค้า");
    }
  });

  it("link errors link to the pairing-code page, or drop the button without an app URL", () => {
    expect(flat(linkInvalidCodeMessage("https://app.test/"))).toContain(
      "https://app.test/settings/integrations"
    );
    const bare = linkInvalidCodeMessage("");
    if (bare.contents.type !== "bubble") throw new Error("expected a flex bubble");
    expect(bare.contents.footer).toBeUndefined();
    expect(flat(bare)).toContain("หมดอายุ");
  });

  it("a recorded resent slip shows the original record and says nothing was duplicated", () => {
    const text = flat(resentReceiptMessage({ ...EXPENSE, status: "confirmed" }));
    expect(text).toContain("สลิปนี้บันทึกไปแล้ว");
    expect(text).toContain("฿185.00");
    expect(text).toContain("ร้านกาแฟ");
    expect(text).toContain("ไม่ได้บันทึกซ้ำ");
  });
});

// ---------- Scheduled-notification push builders ----------

import {
  billReminderMessage,
  billsMessage,
  budgetWarningMessage,
  dailySummaryMessage,
  monthlySummaryMessage,
  pendingReminderMessage,
} from "./messages";
import type { UpcomingBill } from "@/lib/finance-calc";

describe("notification push builders", () => {
  it("daily summary carries the four numbers + dashboard link", () => {
    const text = flat(dailySummaryMessage({
      dateISO: "2026-10-03",
      todayTotal: 425,
      todayCount: 3,
      monthTotal: 12340,
      pendingCount: 2,
      appUrl: "https://fin.example.com/",
    }));

    expect(text).toContain("สรุปประจำวัน");
    expect(text).toContain("03/10/2026");
    expect(text).toContain("฿425.00");
    expect(text).toContain("3 รายการ");
    expect(text).toContain("฿12,340.00");
    expect(text).toContain("2 รายการ");
    expect(text).toContain("https://fin.example.com");
  });

  it("monthly summary lists income/expense/balance/top category/count", () => {
    const text = flat(monthlySummaryMessage({
      monthKey: "2026-09",
      income: 45000,
      expense: 23400,
      balance: 21600,
      topCategory: { category: "อาหาร", total: 8200 },
      entryCount: 57,
      appUrl: "https://fin.example.com",
    }));

    expect(text).toContain("สรุปเดือนก.ย. 2569");
    expect(text).toContain("+฿45,000.00");
    expect(text).toContain("−฿23,400.00");
    expect(text).toContain("คงเหลือจากรายการที่บันทึก");
    expect(text).toContain("฿21,600.00");
    expect(text).toContain("อาหาร (฿8,200.00)");
    expect(text).toContain("57 รายการ");
  });

  it("monthly summary without spending shows '-' as the top category", () => {
    const text = flat(monthlySummaryMessage({
      monthKey: "2026-09",
      income: 0,
      expense: 0,
      balance: 0,
      topCategory: null,
      entryCount: 0,
      appUrl: "",
    }));

    expect(text).toContain("หมวดหมู่ที่ใช้มากที่สุด");
    expect(text).toContain("-");
    // No configured URL → no link button at all, never a broken one.
    expect(text).not.toContain("http");
  });

  const BILL: UpcomingBill = {
    id: "b-1",
    userId: "u-1",
    name: "ค่าไฟ",
    amount: 800,
    frequency: "monthly",
    dueDay: 6,
    dueMonth: null,
    category: "บิล",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    nextDueDate: "2026-10-06",
    daysUntil: 3,
  };

  it("bill reminder names the bill, amount, due date and days left", () => {
    const text = flat(billReminderMessage(BILL, "https://fin.example.com"));

    expect(text).toContain("ค่าไฟ");
    expect(text).toContain("฿800.00");
    expect(text).toContain("06/10/2026");
    expect(text).toContain("เหลืออีก 3 วัน");
    expect(text).toContain("/bills");
  });

  it("bill reminder and /bills both carry a pay button for that occurrence", () => {
    const payData = (message: LineMessage) =>
      JSON.stringify(message).match(/bill:pay:[^"]+/g) ?? [];
    expect(payData(billReminderMessage(BILL, ""))).toEqual([`bill:pay:${BILL.id}:2026-10-06`]);
    expect(payData(billsMessage([BILL, { ...BILL, id: "b-2", nextDueDate: "2026-10-09" }]))).toEqual([
      `bill:pay:${BILL.id}:2026-10-06`,
      "bill:pay:b-2:2026-10-09",
    ]);
  });

  it("bill reminder due today says so", () => {
    const text = flat(billReminderMessage({ ...BILL, daysUntil: 0 }, ""));
    expect(text).toContain("ครบกำหนดวันนี้");
  });

  it("budget warning shows near-limit state at 80%+", () => {
    const text = flat(budgetWarningMessage({
      category: "อาหาร",
      budgetAmount: 5000,
      spentAmount: 4300,
      remainingAmount: 700,
      over: false,
      appUrl: "https://fin.example.com",
    }));

    expect(text).toContain("หมวด อาหาร");
    expect(text).toContain("งบใกล้เต็ม");
    expect(text).toContain("86%");
    expect(text).toContain("฿5,000.00");
    expect(text).toContain("฿4,300.00");
    expect(text).toContain("฿700.00");
    expect(text).toContain("/budgets");
  });

  it("budget warning over budget shows the overrun, not a negative remainder", () => {
    const text = flat(budgetWarningMessage({
      category: "เดินทาง",
      budgetAmount: 1000,
      spentAmount: 1300,
      remainingAmount: -300,
      over: true,
      appUrl: "",
    }));

    expect(text).toContain("เกินงบประมาณ");
    expect(text).toContain("฿300.00");
    expect(text).not.toContain("฿-300.00");
  });

  it("pending reminder shows the count and link only (no line items)", () => {
    const text = flat(pendingReminderMessage(2, "https://fin.example.com"));

    expect(text).toContain("2 รายการ");
    expect(text).toContain("24 ชั่วโมง");
    expect(text).toContain("https://fin.example.com");
  });
});
