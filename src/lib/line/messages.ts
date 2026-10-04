// LINE reply message builders — pure functions, no I/O. Every user-
// facing string the webhook can send lives here (Thai, mirroring the
// Discord bot's wording) so wording stays reviewable in one place.
//
// Structural types match the LINE Messaging API message schema; only
// text messages (optionally with quick replies) are used this round.

import { formatThaiDate } from "@/lib/dates";
import { formatMonthLabel } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";
import type { UpcomingBill } from "@/lib/finance-calc";
import type { FinanceSnapshot } from "@/lib/data/dashboard-core";
import type { LineNotificationPrefs } from "@/services/line-finance-adapter";

import { buildPostbackData } from "./postback";

// ---------- LINE message schema (subset) ----------

export type LinePostbackAction = {
  type: "postback";
  label: string;
  data: string;
  /** Text shown in the chat as the user's "sent" message. */
  displayText?: string;
};

export type LineQuickReply = {
  items: { type: "action"; action: LinePostbackAction }[];
};

export type LineTextMessage = {
  type: "text";
  text: string;
  quickReply?: LineQuickReply;
};

/** The review quick reply shared by pending/edit cards. */
function reviewQuickReply(expenseId: string): LineQuickReply {
  return {
    items: [
      {
        type: "action",
        action: {
          type: "postback",
          label: "ยืนยัน",
          data: buildPostbackData("confirm", expenseId),
          displayText: "ยืนยันรายการ",
        },
      },
      {
        type: "action",
        action: {
          type: "postback",
          label: "แก้ไข",
          data: buildPostbackData("edit", expenseId),
          displayText: "แก้ไขรายการ",
        },
      },
      {
        type: "action",
        action: {
          type: "postback",
          label: "ยกเลิก",
          data: buildPostbackData("cancel", expenseId),
          displayText: "ยกเลิกรายการ",
        },
      },
    ],
  };
}

/** ฿ with thousands separators — e.g. ฿45,000.00 */
function baht(amount: number): string {
  return `฿${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function percent(confidence: number | null | undefined): string {
  return `${Math.round((confidence ?? 0) * 100)}%`;
}

// ---------- Generic ----------

/** Usage help — sent for unparseable text messages. */
export function usageMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "รูปแบบที่รองรับ:",
      "• /expense 120 อาหาร ร้านกาแฟ",
      "• อาหาร 120",
      "• /edit <id> <ยอด> <หมวด> [ร้าน] — แก้ไขรายการที่รอตรวจสอบ",
      "",
      "หรือส่งรูปใบเสร็จ/สลิปมาได้เลย ระบบจะอ่านแล้วให้ยืนยัน",
    ].join("\n"),
  };
}

/** Account not linked — the user must connect from the dashboard. */
export function accountNotLinkedMessage(appUrl: string): LineTextMessage {
  return {
    type: "text",
    text: [
      "ยังไม่ได้เชื่อมบัญชี LINE กับ Dashboard",
      "",
      `สร้างรหัสเชื่อมต่อได้ที่ ${appUrl}/settings/integrations (เชื่อมต่อ LINE → รับรหัส) แล้วส่ง /link <รหัส> กลับมาที่แชทนี้`,
    ].join("\n"),
  };
}

/** /link <code> — pairing-code link results (the web issues the code). */
export function linkSuccessMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "เชื่อมต่อ LINE กับบัญชีสำเร็จแล้ว 🎉",
      "",
      'ลองบันทึกรายการแรกเลย: ส่ง "อาหาร 120" หรือรูปใบเสร็จมาได้เลย',
    ].join("\n"),
  };
}

export function linkInvalidCodeMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "รหัสเชื่อมต่อไม่ถูกต้องหรือหมดอายุ (อายุ 10 นาที)",
      "สร้างรหัสใหม่ได้ที่หน้าเว็บ: การตั้งค่า → การเชื่อมต่อ → เชื่อมต่อ LINE",
    ].join("\n"),
  };
}

export function linkAlreadyLinkedMessage(): LineTextMessage {
  return {
    type: "text",
    text: "LINE นี้เชื่อมต่อกับบัญชีของคุณอยู่แล้ว — ใช้งานได้เลย",
  };
}

export function linkLineTakenMessage(): LineTextMessage {
  return {
    type: "text",
    text: "LINE นี้ถูกเชื่อมต่อกับบัญชีอื่นอยู่ — ยกเลิกการเชื่อมต่อจากบัญชีเดิมก่อน แล้วลองอีกครั้ง",
  };
}

export function linkUsageMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "รูปแบบไม่ถูกต้อง — ใช้ /link <รหัส 6 หลัก> เช่น /link 123456",
      "สร้างรหัสได้ที่หน้าเว็บ: การตั้งค่า → การเชื่อมต่อ → เชื่อมต่อ LINE",
    ].join("\n"),
  };
}

/** Something failed on our side — safe to retry. */
export function genericErrorMessage(): LineTextMessage {
  return {
    type: "text",
    text: "ขออภัย เกิดข้อผิดพลาดชั่วคราว กรุณาลองใหม่อีกครั้ง",
  };
}

// ---------- Text expense ----------

/** Success card for a confirmed chat-typed expense. */
export function expenseSavedMessage(expense: Expense): LineTextMessage {
  return {
    type: "text",
    text: [
      "บันทึกรายจ่ายแล้ว",
      "",
      `ร้านค้า: ${expense.merchantName ?? "-"}`,
      `จำนวนเงิน: ${baht(expense.amount)}`,
      `วันที่: ${formatThaiDate(expense.expenseDate)}`,
      `หมวดหมู่: ${expense.category}`,
      "สถานะ: ยืนยันแล้ว",
    ].join("\n"),
  };
}

// ---------- Receipt (image) flow ----------

/** The pending-review card with confirm/edit/cancel quick replies. */
export function pendingReviewMessage(expense: Expense): LineTextMessage {
  return {
    type: "text",
    text: [
      "📄 รายการจากสลิป — รอตรวจสอบ",
      "",
      `ร้านค้า: ${expense.merchantName ?? "-"}`,
      `จำนวนเงิน: ${baht(expense.amount)}`,
      `วันที่: ${formatThaiDate(expense.expenseDate)}`,
      `หมวดหมู่: ${expense.category}`,
      `วิธีชำระเงิน: ${expense.paymentMethod ?? "-"}`,
      `ความมั่นใจ (AI): ${percent(expense.aiConfidence)}`,
      "สถานะ: รอตรวจสอบ",
      "",
      "กดปุ่มด้านล่างเพื่อยืนยัน แก้ไข หรือยกเลิกรายการนี้",
    ].join("\n"),
    quickReply: reviewQuickReply(expense.id),
  };
}

/** OCR ran but the amount was unreadable — nothing was created. */
export function amountUnreadableMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "อ่านยอดรวมจากสลิปไม่ได้ ระบบยังไม่ได้บันทึกรายการ (ไม่ใช้ยอด 0)",
      "",
      "กรุณาพิมพ์ยอดเองด้วยรูปแบบ /expense <ยอด> <หมวด> [ร้าน]",
      "เช่น /expense 185 อาหาร ร้านกาแฟ",
    ].join("\n"),
  };
}

/** OCR provider failed entirely — nothing was created. */
export function ocrFailedMessage(): LineTextMessage {
  return {
    type: "text",
    text: "อ่านสลิปไม่สำเร็จในขณะนี้ กรุณาลองส่งรูปใหม่อีกครั้ง หรือพิมพ์รายการด้วยตัวเอง",
  };
}

/** The image content was not a supported type. */
export function invalidImageTypeMessage(): LineTextMessage {
  return {
    type: "text",
    text: "รองรับเฉพาะรูป JPG, PNG หรือ WEBP เท่านั้น กรุณาส่งรูปใบเสร็จใหม่อีกครั้ง",
  };
}

// ---------- Review actions ----------

/** Final card after a successful confirm. */
export function expenseConfirmedMessage(expense: Expense): LineTextMessage {
  return {
    type: "text",
    text: [
      "บันทึกรายจ่ายแล้ว",
      "",
      `ร้านค้า: ${expense.merchantName ?? "-"}`,
      `จำนวนเงิน: ${baht(expense.amount)}`,
      `หมวดหมู่: ${expense.category}`,
      "สถานะ: ยืนยันแล้ว",
    ].join("\n"),
  };
}

/** Final card after a cancellation — the row is kept, never deleted. */
export function expenseCancelledMessage(expense: Expense): LineTextMessage {
  return {
    type: "text",
    text: [
      "ยกเลิกรายการแล้ว",
      "",
      `ร้านค้า: ${expense.merchantName ?? "-"}`,
      `จำนวนเงิน: ${baht(expense.amount)}`,
      `วันที่: ${formatThaiDate(expense.expenseDate)}`,
      "สถานะ: ยกเลิก (ประวัติยังถูกเก็บไว้)",
    ].join("\n"),
  };
}

/** Card after a successful edit — still pending, buttons back. */
export function expenseEditedMessage(expense: Expense): LineTextMessage {
  return {
    type: "text",
    text: [
      "แก้ไขรายการแล้ว — ยังรอตรวจสอบ",
      "",
      `ร้านค้า: ${expense.merchantName ?? "-"}`,
      `จำนวนเงิน: ${baht(expense.amount)}`,
      `วันที่: ${formatThaiDate(expense.expenseDate)}`,
      `หมวดหมู่: ${expense.category}`,
      "",
      "กดปุ่มด้านล่างเพื่อยืนยันหรือยกเลิกรายการนี้",
    ].join("\n"),
    quickReply: reviewQuickReply(expense.id),
  };
}

/** How to edit — LINE has no modal, so editing happens by message. */
export function editPromptMessage(expense: Expense): LineTextMessage {
  return {
    type: "text",
    text: [
      "แก้ไขรายการด้วยการพิมพ์ข้อความ:",
      "",
      `/edit ${expense.id} <ยอด> <หมวด> [ร้าน]`,
      "",
      `ค่าปัจจุบัน — ยอด ${baht(expense.amount)} · หมวด ${expense.category} · ร้าน ${expense.merchantName ?? "-"}`,
      `ตัวอย่าง: /edit ${expense.id} 200 อาหาร ร้านใหม่`,
    ].join("\n"),
  };
}

/** Malformed /edit message. */
export function invalidEditUsageMessage(): LineTextMessage {
  return {
    type: "text",
    text: 'รูปแบบแก้ไขไม่ถูกต้อง — ใช้ /edit <id> <ยอด> <หมวด> [ร้าน] เช่น /edit 22222222-2222-2222-2222-222222222222 200 อาหาร ร้านใหม่',
  };
}

/** Wrong id OR not the owner — indistinguishable by design. */
export function expenseNotFoundMessage(): LineTextMessage {
  return {
    type: "text",
    text: "ไม่พบรายการนี้ (หรือไม่ใช่รายการของคุณ)",
  };
}

/** Someone (or an earlier tap) already transitioned the expense. */
export function expenseAlreadyActionedMessage(): LineTextMessage {
  return {
    type: "text",
    text: "รายการนี้ถูกดำเนินการไปแล้ว",
  };
}

// ---------- UX round: menu / help / summary / bills / income / notify ----------

/** Full usage guide — the menu:help answer and /help reply. */
export function helpMessage(appUrl: string): LineTextMessage {
  return {
    type: "text",
    text: [
      "📖 วิธีใช้งาน",
      "",
      "บันทึกรายจ่าย (ยืนยันทันที)",
      "• /expense 120 อาหาร ร้านกาแฟ",
      "• อาหาร 120",
      "",
      "บันทึกรายรับ",
      "• /income 45000 เงินเดือน",
      "",
      "ส่งรูปใบเสร็จ/สลิป มาได้เลย — ระบบอ่านแล้วให้กดยืนยัน",
      "",
      "คำสั่งอื่น ๆ",
      "• /summary — สรุปเดือนนี้",
      "• /bills — บิลใกล้ถึงกำหนด",
      "• /edit <id> <ยอด> <หมวด> [ร้าน] — แก้ไขรายการที่รอตรวจสอบ",
      "• /notify — ดู/ตั้งค่าการแจ้งเตือน (เช่น /notify bills off)",
      "• /link <รหัส> — เชื่อมต่อบัญชีนี้กับเว็บ (สร้างรหัสที่หน้าการเชื่อมต่อ)",
      "",
      `ดูข้อมูลทั้งหมด: ${appUrl || "(ตั้ง NEXT_PUBLIC_APP_URL)"}`,
      "หรือกดปุ่มที่แถบเมนูด้านล่างแทนก็ได้",
    ].join("\n"),
  };
}

/** Menu tap → guide the user into the matching message format. */
export function addExpensePromptMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "กรอกรายจ่ายจากข้อความเลย:",
      "",
      "/expense <ยอด> <หมวด> [ร้าน]",
      "เช่น /expense 120 อาหาร ร้านกาแฟ",
      "หรือแบบสั้น: อาหาร 120",
      "",
      "ส่งรูปสลิปมาก็ได้ ระบบจะอ่านให้แล้วรอคุณยืนยัน",
    ].join("\n"),
  };
}

/** Menu tap → income format guide. */
export function addIncomePromptMessage(): LineTextMessage {
  return {
    type: "text",
    text: [
      "กรอกรายรับจากข้อความเลย:",
      "",
      "/income <ยอด> <ประเภท> [โน้ต]",
      "เช่น /income 45000 เงินเดือน",
      "",
      `ประเภทที่รองรับ: เงินเดือน, โบนัส, ฟรีแลนซ์, ขายของ, ดอกเบี้ย/เงินปันผล, อื่น ๆ`,
    ].join("\n"),
  };
}

/** Empty-state rule: no data is shown as no data — never fake zeros
 *  dressed up as a summary. */
export function summaryMessage(snap: FinanceSnapshot): LineTextMessage {
  const hasAny =
    snap.monthlyIncome !== 0 || snap.monthlyExpense !== 0 ||
    snap.pendingExpenses.length > 0;

  const lines = [
    `📊 สรุปเดือน${formatMonthLabel(snap.monthStart.slice(0, 7))}`,
    "",
  ];

  if (!hasAny) {
    lines.push("ยังไม่มีข้อมูลในเดือนนี้", "", "เริ่มบันทึกด้วยข้อความ เช่น อาหาร 120 หรือส่งรูปสลิปมาได้เลย");
    return { type: "text", text: lines.join("\n") };
  }

  lines.push(
    `รายรับ: ${baht(snap.monthlyIncome)}`,
    `รายจ่าย (ยืนยันแล้ว): ${baht(snap.monthlyExpense)}`,
    `คงเหลือจากรายการ: ${baht(snap.monthlyBalance)}`
  );

  if (snap.pendingExpenses.length > 0) {
    lines.push(`รอตรวจสอบ: ${snap.pendingExpenses.length} รายการ`);
  }

  if (snap.safeToSpend) {
    const status =
      snap.safeToSpend.status === "safe"
        ? "ปลอดภัย"
        : snap.safeToSpend.status === "caution"
          ? "ควรระวัง"
          : "เสี่ยงเกินงบ";
    lines.push(
      `ใช้ได้สบาย ๆ (Safe to Spend): ${baht(snap.safeToSpend.safeToSpend)} — ${status}`
    );
  } else {
    lines.push("", "ยังไม่ได้ตั้งค่า Safe to Spend (ตั้งได้บนหน้าเว็บ → การตั้งค่าทางการเงิน)");
  }

  return { type: "text", text: lines.join("\n") };
}

/** Upcoming bills list — empty state included. */
export function billsMessage(bills: UpcomingBill[]): LineTextMessage {
  if (bills.length === 0) {
    return {
      type: "text",
      text: "ไม่มีบิลที่กำลังจะถึงกำหนด (เพิ่มบิลรายเดือนได้บนหน้าเว็บ → บิลรายเดือน)",
    };
  }
  const lines = ["🔔 บิลใกล้ถึงกำหนด", ""];
  for (const bill of bills) {
    const when =
      bill.daysUntil === 0
        ? "วันนี้"
        : `อีก ${bill.daysUntil} วัน (${formatThaiDate(bill.nextDueDate)})`;
    lines.push(`• ${bill.name} — ${baht(bill.amount)} · ${when}`);
  }
  return { type: "text", text: lines.join("\n") };
}

/** Income saved card. */
export function incomeSavedMessage(income: Income): LineTextMessage {
  return {
    type: "text",
    text: [
      "บันทึกรายรับแล้ว",
      "",
      `จำนวนเงิน: ${baht(income.amount)}`,
      `วันที่: ${formatThaiDate(income.incomeDate)}`,
      `ประเภท: ${income.incomeType}`,
    ].join("\n"),
  };
}

/** Malformed /income. */
export function incomeUsageMessage(): LineTextMessage {
  return {
    type: "text",
    text: 'รูปแบบรายรับไม่ถูกต้อง — ใช้ /income <ยอด> <ประเภท> [โน้ต] เช่น /income 45000 เงินเดือน',
  };
}

function notifyLabel(prefs: LineNotificationPrefs): string {
  return [
    `• บิลใกล้ถึงกำหนด: ${prefs.billsEnabled ? "เปิด" : "ปิด"}`,
    `• เตือนสลิปที่รอตรวจสอบ: ${prefs.pendingEnabled ? "เปิด" : "ปิด"}`,
  ].join("\n");
}

/** /notify — current switches. */
export function notifyStatusMessage(
  prefs: LineNotificationPrefs
): LineTextMessage {
  return {
    type: "text",
    text: [
      "🔔 การแจ้งเตือน",
      "",
      notifyLabel(prefs),
      "",
      "เปลี่ยนได้ด้วย /notify bills on|off · /notify pending on|off · /notify on|off",
    ].join("\n"),
  };
}

/** After a successful switch change. */
export function notifyUpdatedMessage(
  prefs: LineNotificationPrefs
): LineTextMessage {
  return {
    type: "text",
    text: ["ตั้งค่าการแจ้งเตือนแล้ว", "", notifyLabel(prefs)].join("\n"),
  };
}

/** Malformed /notify. */
export function notifyUsageMessage(): LineTextMessage {
  return {
    type: "text",
    text: 'รูปแบบไม่ถูกต้อง — ใช้ /notify · /notify on|off · /notify bills on|off · /notify pending on|off',
  };
}

// ---------- Scheduled notifications (pushes from the jobs) ----------

/** Dashboard link, with a hint when the app URL is not configured. */
function dashboardLink(appUrl: string, path = ""): string {
  const base = appUrl.replace(/\/+$/, "");
  return base ? `${base}${path}` : "(ตั้ง NEXT_PUBLIC_APP_URL)";
}

/** 20:00 daily recap — today's spend, the month so far, pending. */
export function dailySummaryMessage(input: {
  dateISO: string;
  todayTotal: number;
  todayCount: number;
  monthTotal: number;
  pendingCount: number;
  appUrl: string;
}): LineTextMessage {
  return {
    type: "text",
    text: [
      `📊 สรุปประจำวัน — ${formatThaiDate(input.dateISO)}`,
      "",
      `รายจ่ายวันนี้: ${baht(input.todayTotal)} (${input.todayCount} รายการ)`,
      `รายจ่ายเดือนนี้: ${baht(input.monthTotal)}`,
      `รายการรอตรวจสอบ: ${input.pendingCount} รายการ`,
      "",
      `ดูรายละเอียด: ${dashboardLink(input.appUrl)}`,
    ].join("\n"),
  };
}

/** 1st-of-month recap of the month that just ended. */
export function monthlySummaryMessage(input: {
  monthKey: string;
  income: number;
  expense: number;
  balance: number;
  /** Highest-spending confirmed category, null when nothing was spent. */
  topCategory: { category: string; total: number } | null;
  /** Confirmed expense entries of the month. */
  entryCount: number;
  appUrl: string;
}): LineTextMessage {
  const top = input.topCategory
    ? `${input.topCategory.category} (${baht(input.topCategory.total)})`
    : "-";
  return {
    type: "text",
    text: [
      `📊 สรุปเดือน${formatMonthLabel(input.monthKey)}`,
      "",
      `รายรับ: ${baht(input.income)}`,
      `รายจ่าย: ${baht(input.expense)}`,
      `คงเหลือจากรายการที่บันทึก: ${baht(input.balance)}`,
      `หมวดหมู่ที่ใช้มากที่สุด: ${top}`,
      `จำนวนรายการ: ${input.entryCount} รายการ`,
      "",
      `ดูรายละเอียด: ${dashboardLink(input.appUrl)}`,
    ].join("\n"),
  };
}

/** One push per bill inside the 3-day lead window. */
export function billReminderMessage(
  bill: UpcomingBill,
  appUrl: string
): LineTextMessage {
  const when =
    bill.daysUntil === 0
      ? `ครบกำหนดวันนี้ (${formatThaiDate(bill.nextDueDate)})`
      : `ครบกำหนด ${formatThaiDate(bill.nextDueDate)} (เหลืออีก ${bill.daysUntil} วัน)`;
  return {
    type: "text",
    text: [
      "🔔 บิลใกล้ครบกำหนด",
      "",
      `${bill.name} — ${baht(bill.amount)}`,
      when,
      "",
      `ดูบิลทั้งหมด: ${dashboardLink(appUrl, "/bills")}`,
    ].join("\n"),
  };
}

/** Budget at ≥80% used, or over budget. */
export function budgetWarningMessage(input: {
  category: string;
  budgetAmount: number;
  spentAmount: number;
  remainingAmount: number;
  /** true when spent exceeds the budget (not merely close). */
  over: boolean;
  appUrl: string;
}): LineTextMessage {
  const percentUsed = input.budgetAmount > 0
    ? Math.round((input.spentAmount / input.budgetAmount) * 100)
    : 100;
  const remainingLine = input.over
    ? `เกินงบไปแล้ว: ${baht(Math.abs(input.remainingAmount))}`
    : `ยอดคงเหลือ: ${baht(input.remainingAmount)}`;
  return {
    type: "text",
    text: [
      `⚠️ งบประมาณหมวด ${input.category}`,
      "",
      `งบประมาณ: ${baht(input.budgetAmount)}`,
      `ยอดใช้ไป: ${baht(input.spentAmount)} (${percentUsed}%)`,
      remainingLine,
      `สถานะ: ${input.over ? "เกินงบ" : "ใกล้เกินงบ"}`,
      "",
      `ดูงบประมาณ: ${dashboardLink(input.appUrl, "/budgets")}`,
    ].join("\n"),
  };
}

/** Pending receipts that have waited more than 24 hours — count only. */
export function pendingReminderMessage(
  pendingCount: number,
  appUrl: string
): LineTextMessage {
  return {
    type: "text",
    text: [
      "⏰ มีสลิปที่รอตรวจสอบ",
      "",
      `จำนวน ${pendingCount} รายการที่รอตรวจสอบมากกว่า 24 ชั่วโมง`,
      "",
      `ตรวจสอบได้ที่: ${dashboardLink(appUrl)}`,
    ].join("\n"),
  };
}
