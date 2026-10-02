// LINE reply message builders — pure functions, no I/O. Every user-
// facing string the webhook can send lives here (Thai, mirroring the
// Discord bot's wording) so wording stays reviewable in one place.
//
// Structural types match the LINE Messaging API message schema; only
// text messages (optionally with quick replies) are used this round.

import { formatThaiDate } from "@/lib/dates";
import type { Expense } from "@/types/finance";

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

function baht(amount: number): string {
  return `฿${amount.toFixed(2)}`;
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
      `เชื่อมบัญชีที่ ${appUrl}/settings/integrations ก่อนเริ่มใช้งาน (หากยังเชื่อมไม่ได้ ติดต่อผู้ดูแลระบบ)`,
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
