// LINE reply message builders — pure functions, no I/O. Every user-
// facing string the webhook can send lives here (Thai, mirroring the
// Discord bot's wording) so wording stays reviewable in one place.
//
// Structural types match the LINE Messaging API message schema. Every
// reply is a Flex card; there is deliberately no plain-text type.

import { formatThaiDate } from "@/lib/dates";
import { formatDueIn, formatMonthLabel } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";
import type { UpcomingBill } from "@/lib/finance-calc";
import type { FinanceSnapshot } from "@/lib/data/dashboard-core";
import type { LineNotificationPrefs } from "@/services/line-finance-adapter";

import { buildBillPayPostbackData, buildPostbackData } from "./postback";

// ---------- LINE message schema (subset) ----------

export type LinePostbackAction = {
  type: "postback";
  label: string;
  data: string;
  /** Text shown in the chat as the user's "sent" message. */
  displayText?: string;
};

// ---------- Flex (styled cards) ----------
//
// The chat equivalent of the Rich Menu redesign: one card per reply,
// mint/emerald palette, a colored header band with the emoji + title,
// label-left/value-right rows, hairline separators, one big accent
// number, and pill footer buttons — the layout of the approved
// reference, expressed in LINE's Flex Message schema.

export type FlexAction =
  | (LinePostbackAction & { type: "postback" })
  | { type: "uri"; uri: string; label: string }
  /** Sends the text as if the user typed it — tappable examples. */
  | { type: "message"; label: string; text: string };

export type FlexTextSize =
  | "xxs" | "xs" | "sm" | "md" | "lg" | "xl" | "xxl";

export type FlexComponent =
  | {
      type: "box";
      layout: "vertical" | "horizontal" | "baseline";
      contents: FlexComponent[];
      flex?: number;
      spacing?: string;
      margin?: string;
      backgroundColor?: string;
      borderColor?: string;
      cornerRadius?: string;
      borderWidth?: string;
      paddingAll?: string;
      justifyContent?: "flex-start" | "center" | "flex-end" | "space-between";
      alignItems?: "flex-start" | "center" | "flex-end";
      width?: string;
      maxWidth?: string;
      height?: string;
      action?: FlexAction;
    }
  | {
      type: "text";
      text: string;
      size?: FlexTextSize;
      weight?: "bold" | "regular";
      color?: string;
      wrap?: boolean;
      align?: "start" | "center" | "end";
      flex?: number;
      maxLines?: number;
      margin?: string;
      gravity?: "top" | "center" | "bottom";
    }
  | { type: "separator"; margin?: string; color?: string }
  | {
      type: "image";
      url: string;
      size?: "full" | "xs" | "sm" | "md" | "lg" | "xl" | "xxl";
      aspectRatio?: string;
      aspectMode?: "cover" | "fit";
    }
  | {
      type: "button";
      action: FlexAction;
      style?: "primary" | "secondary" | "link";
      color?: string;
      height?: "sm" | "md";
      margin?: string;
    }
  | { type: "filler"; flex?: number }
  | { type: "spacer"; size?: FlexTextSize };

/** A single Flex bubble (one card). */
export type FlexBubble = {
  type: "bubble";
  header?: { type: "box"; layout: "vertical" | "horizontal"; contents: FlexComponent[]; backgroundColor?: string; paddingTop?: string; paddingBottom?: string; paddingStart?: string; paddingEnd?: string };
  hero?: { type: "image"; url: string; size: "full"; aspectRatio: string; aspectMode: "cover" | "fit" };
  body?: { type: "box"; layout: "vertical"; contents: FlexComponent[]; spacing?: string; paddingAll?: string };
  footer?: { type: "box"; layout: "vertical"; contents: FlexComponent[]; spacing?: string };
  styles?: { header?: { backgroundColor?: string; separator?: boolean }; footer?: { separator?: boolean } };
};

/** Several bubbles the user swipes through (≤ 10). */
export type FlexCarousel = {
  type: "carousel";
  contents: FlexBubble[];
};

export type LineFlexMessage = {
  type: "flex";
  /** Shown in the notification preview — keep it the old first line. */
  altText: string;
  contents: FlexBubble | FlexCarousel;
};

export type LineMessage = LineFlexMessage;

const FLEX = {
  brand: "#5146E0",
  emerald: "#1F9D55",
  emeraldInk: "#0E6245",
  coral: "#E0472F",
  coralSoft: "#FDE7E2",
  coralInk: "#B8361F",
  amber: "#D97706",
  ink: "#0A2540",
  slate: "#697386",
  hairline: "#E9EEF5",
  pill: "#F6F9FC",
  white: "#FFFFFF",
} as const;

/** Colored header band: emoji + bold white title + white date line. */
function flexHeader(bg: string, title: string, caption?: string): FlexBubble["header"] {
  const contents: FlexComponent[] = [
    { type: "text", text: title, size: "lg", weight: "bold", color: FLEX.white },
  ];
  if (caption) {
    // LINE flex colors are hex-only (8-digit hex carries alpha).
    contents.push({ type: "text", text: caption, size: "xs", color: "#FFFFFFD9", margin: "3px" });
  }
  return { type: "box", layout: "vertical", contents, backgroundColor: bg, paddingTop: "18px", paddingBottom: "18px", paddingStart: "24px", paddingEnd: "24px" };
}

/** Label-left / value-right row. */
function flexRow(label: string, value: string, valueColor: string = FLEX.ink): FlexComponent {
  return {
    type: "box",
    layout: "horizontal",
    contents: [
      { type: "text", text: label, size: "sm", color: FLEX.slate, flex: 1 },
      { type: "text", text: value, size: "sm", weight: "bold", color: valueColor, align: "end", wrap: true },
    ],
  };
}

/** The one big number of the card. */
function flexAmount(text: string, color: string): FlexComponent {
  return { type: "text", text, size: "xxl", weight: "bold", color };
}

function flexDivider(): FlexComponent {
  return { type: "separator", color: FLEX.hairline, margin: "md" };
}

/** A footer action that discards something (cancel) — drawn as red text
 *  so it never competes with the filled main button. */
type DangerAction = { danger: FlexAction };

function danger(action: FlexAction): DangerAction {
  return { danger: action };
}

// Colors are the ink shades: white-on-brand and coralInk-on-white
// both clear WCAG AA (4.5:1); the brighter emerald/coral do not.
function primaryButton(action: FlexAction): FlexComponent {
  return { type: "button", action, height: "sm", style: "primary", color: FLEX.brand };
}

/** Footer buttons (max 3 — LINE's per-row limit). The first is the
 *  filled main action, the rest are mint pills, danger ones red text. */
function flexButtons(actions: (FlexAction | DangerAction)[]): NonNullable<FlexBubble["footer"]> {
  return {
    type: "box",
    layout: "vertical",
    spacing: "8px",
    contents: actions.map((item, index): FlexComponent => {
      if ("danger" in item) {
        return { type: "button", action: item.danger, height: "sm", style: "link", color: FLEX.coralInk };
      }
      if (index === 0) return primaryButton(item);
      return { type: "button", action: item, height: "sm", style: "secondary", color: FLEX.pill };
    }),
  };
}

/** Proportional fill bar — two stacked boxes, fill vs track. */
function flexGauge(percent: number, fillColor: string): FlexComponent {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return {
    type: "box",
    layout: "vertical",
    contents: [
      {
        type: "box",
        layout: "horizontal",
        contents: [
          { type: "box", layout: "horizontal", contents: [], backgroundColor: fillColor, flex: clamped, height: "12px", cornerRadius: "6px" },
          { type: "box", layout: "horizontal", contents: [], backgroundColor: "#E9EEF5", flex: 100 - clamped, height: "12px", cornerRadius: "6px" },
        ],
        spacing: "0px",
      },
    ],
    paddingAll: "0px",
  };
}

/** A small fixed-height text line (used inside gauge labels etc.). */
function flexNote(text: string): FlexComponent {
  return { type: "text", text, size: "xs", color: FLEX.slate, wrap: true };
}

/** Body sentence of a notice card. */
function flexLine(text: string): FlexComponent {
  return { type: "text", text, size: "sm", color: FLEX.ink, wrap: true };
}

type NoticeTone = "success" | "info" | "warning" | "error";

const NOTICE_COLOR: Record<NoticeTone, string> = {
  success: FLEX.emerald,
  info: FLEX.slate,
  warning: FLEX.amber,
  error: FLEX.coral,
};

/** Small status card for replies that carry no record of their own
 *  (link results, errors, empty states). The header tone tells the
 *  user at a glance whether it worked. */
function noticeMessage(input: {
  tone: NoticeTone;
  icon: string;
  title: string;
  body: FlexComponent[];
  buttons?: FlexAction[];
}): LineMessage {
  return {
    type: "flex",
    altText: input.title,
    contents: {
      type: "bubble",
      header: flexHeader(NOTICE_COLOR[input.tone], `${input.icon} ${input.title}`),
      body: { type: "box", layout: "vertical", spacing: "8px", contents: input.body },
      ...(input.buttons?.length ? { footer: flexButtons(input.buttons) } : {}),
    },
  };
}

const PENDING_BUTTON: FlexAction = { type: "message", label: "ดูรายการรอตรวจสอบ", text: "/pending" };

/** Web page that issues pairing codes; omitted when the app URL is unset. */
function linkCodeButtons(appUrl: string): FlexAction[] {
  const base = appUrl.trim().replace(/\/+$/, "");
  return base ? [{ type: "uri", uri: `${base}/settings/integrations`, label: "รับรหัสใหม่" }] : [];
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

/** Usage help — a tappable mini-card, so a parse mistake becomes a
 *  one-tap retry instead of retyping. */
export function usageMessage(): LineMessage {
  return {
    type: "flex",
    altText: "รูปแบบที่รองรับ — กดปุ่มด้านล่างเพื่อลองเลย",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.slate, "💬 รูปแบบที่รองรับ"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "8px",
        contents: [
          { type: "text", text: "บันทึกรายจ่ายด้วยข้อความ:", size: "sm", color: FLEX.slate },
          { type: "text", text: "• /expense 120 อาหาร ร้านกาแฟ\n• อาหาร 120", size: "sm", color: FLEX.ink, wrap: true },
          flexDivider(),
          { type: "text", text: "หรือส่งรูปใบเสร็จ/สลิปมาได้เลย ระบบจะอ่านแล้วให้ยืนยัน", size: "sm", color: FLEX.slate, wrap: true },
        ],
      },
      footer: flexButtons([
        { type: "message", label: "ลองเลย: อาหาร 120", text: "อาหาร 120" },
        { type: "message", label: "แบบเต็ม: /expense 120 อาหาร ร้านกาแฟ", text: "/expense 120 อาหาร ร้านกาแฟ" },
      ]),
    },
  };
}

/** Account not linked — the card that ends the dead end: steps plus
 *  a button straight to the page that issues the pairing code. */
export function accountNotLinkedMessage(appUrl: string): LineMessage {
  return {
    type: "flex",
    altText: "ยังไม่ได้เชื่อมบัญชี LINE กับ Dashboard",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "🔗 เชื่อมบัญชี LINE กับ Dashboard"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: "เชื่อมครั้งเดียว ใช้ได้ทั้งบันทึกผ่านแชทและรับการแจ้งเตือน", size: "sm", color: FLEX.slate, wrap: true },
          flexDivider(),
          flexRow("1️⃣", "กดปุ่มด้านล่างเพื่อรับรหัส 6 หลัก"),
          flexRow("2️⃣", "ส่ง /link <รหัส> กลับมาที่แชทนี้"),
        ],
      },
      footer: flexButtons([
        { type: "uri", uri: `${appUrl}/settings/integrations`, label: "รับรหัสเชื่อมต่อ" },
      ]),
    },
  };
}

/** /link <code> — pairing-code link results (the web issues the code). */
export function linkSuccessMessage(): LineMessage {
  return noticeMessage({
    tone: "success",
    icon: "🎉",
    title: "เชื่อมต่อ LINE กับบัญชีสำเร็จแล้ว",
    body: [flexLine("ลองบันทึกรายการแรกเลย ส่งข้อความหรือรูปใบเสร็จมาได้เลย")],
    buttons: [
      { type: "message", label: "ลองเลย: อาหาร 120", text: "อาหาร 120" },
      { type: "message", label: "ดูวิธีใช้งาน", text: "/help" },
    ],
  });
}

export function linkInvalidCodeMessage(appUrl: string): LineMessage {
  return noticeMessage({
    tone: "warning",
    icon: "🔑",
    title: "รหัสเชื่อมต่อไม่ถูกต้องหรือหมดอายุ",
    body: [
      flexLine("รหัสมีอายุ 10 นาที"),
      flexNote("สร้างรหัสใหม่ได้ที่หน้าเว็บ: การตั้งค่า → การเชื่อมต่อ → เชื่อมต่อ LINE"),
    ],
    buttons: linkCodeButtons(appUrl),
  });
}

export function linkAlreadyLinkedMessage(): LineMessage {
  return noticeMessage({
    tone: "success",
    icon: "✅",
    title: "LINE นี้เชื่อมต่อกับบัญชีของคุณอยู่แล้ว",
    body: [flexLine("ใช้งานได้เลย")],
    buttons: [{ type: "message", label: "ดูวิธีใช้งาน", text: "/help" }],
  });
}

export function linkLineTakenMessage(): LineMessage {
  return noticeMessage({
    tone: "error",
    icon: "⛔",
    title: "LINE นี้ถูกเชื่อมต่อกับบัญชีอื่นอยู่",
    body: [flexLine("ยกเลิกการเชื่อมต่อจากบัญชีเดิมก่อน แล้วลองอีกครั้ง")],
  });
}

export function linkRateLimitedMessage(appUrl: string): LineMessage {
  return noticeMessage({
    tone: "error",
    icon: "⏳",
    title: "ใส่รหัสผิดหลายครั้งเกินไป",
    body: [
      flexLine("กรุณารอ 15 นาทีแล้วลองใหม่"),
      flexNote("สร้างรหัสใหม่ได้ที่หน้าเว็บ: การตั้งค่า → การเชื่อมต่อ → เชื่อมต่อ LINE"),
    ],
    buttons: linkCodeButtons(appUrl),
  });
}

export function linkUsageMessage(appUrl: string): LineMessage {
  return noticeMessage({
    tone: "info",
    icon: "💬",
    title: "รูปแบบ /link ไม่ถูกต้อง",
    body: [
      flexLine("ใช้ /link <รหัส 6 หลัก> เช่น /link 123456"),
      flexNote("สร้างรหัสได้ที่หน้าเว็บ: การตั้งค่า → การเชื่อมต่อ → เชื่อมต่อ LINE"),
    ],
    buttons: linkCodeButtons(appUrl),
  });
}

/** Something failed on our side — safe to retry. */
export function genericErrorMessage(): LineMessage {
  return noticeMessage({
    tone: "error",
    icon: "⚠️",
    title: "เกิดข้อผิดพลาดชั่วคราว",
    body: [flexLine("ขออภัย กรุณาลองใหม่อีกครั้ง")],
  });
}

/** A validation message from the data layer (Thai, user-safe). */
export function invalidInputMessage(reason: string): LineMessage {
  return noticeMessage({
    tone: "info",
    icon: "💬",
    title: "ข้อมูลไม่ถูกต้อง",
    body: [flexLine(reason)],
  });
}

// ---------- Text expense ----------

/** The user's add-expense illustration, served from the app itself. */
function expenseHero(appUrl: string): NonNullable<FlexBubble["hero"]> {
  return {
    type: "image",
    url: `${appUrl.replace(/\/+$/, "")}/line/add-expense.jpg`,
    size: "full",
    aspectRatio: "1024:683",
    aspectMode: "cover",
  };
}

/** Success card for a confirmed chat-typed expense. */
export function expenseSavedMessage(expense: Expense, appUrl?: string): LineMessage {
  const footer = appUrl
    ? flexButtons([
        { type: "uri", uri: `${appUrl}/expenses`, label: "ดูรายจ่ายทั้งหมด" },
      ])
    : undefined;
  return {
    type: "flex",
    altText: "บันทึกรายจ่ายแล้ว",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "✅ บันทึกรายจ่ายแล้ว", formatThaiDate(expense.expenseDate)),
      ...(appUrl ? { hero: expenseHero(appUrl) } : {}),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(`−${baht(expense.amount)}`, FLEX.coral),
          flexDivider(),
          flexRow("ร้านค้า", expense.merchantName ?? "-"),
          flexRow("หมวดหมู่", expense.category),
          ...(expense.paymentMethod ? [flexRow("วิธีชำระเงิน", expense.paymentMethod)] : []),
          flexRow("สถานะ", "ยืนยันแล้ว", FLEX.emeraldInk),
        ],
      },
      ...(footer ? { footer } : {}),
    },
  };
}

// ---------- Receipt (image) flow ----------

/** The pending-review card with confirm/edit/cancel footer buttons.
 *  `resent` tells the user this is the card for a slip they already sent. */
export function pendingReviewMessage(
  expense: Expense,
  options: { resent?: boolean } = {}
): LineMessage {
  const title = options.resent
    ? "📄 สลิปนี้ส่งมาแล้ว — รอตรวจสอบ"
    : "📄 รายการจากสลิป — รอตรวจสอบ";
  return {
    type: "flex",
    altText: title.replace("📄 ", ""),
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.amber, title, formatThaiDate(expense.expenseDate)),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(baht(expense.amount), FLEX.ink),
          flexDivider(),
          flexRow("ร้านค้า", expense.merchantName ?? "-"),
          flexRow("หมวดหมู่", expense.category),
          flexRow("วิธีชำระเงิน", expense.paymentMethod ?? "-"),
          flexRow("ความมั่นใจ (AI)", percent(expense.aiConfidence), FLEX.slate),
          flexRow("สถานะ", "รอตรวจสอบ", FLEX.amber),
          { type: "text", text: "กดปุ่มด้านล่างเพื่อยืนยัน แก้ไข หรือยกเลิกรายการนี้", size: "xs", color: FLEX.slate, wrap: true, margin: "md" },
        ],
      },
      footer: flexButtons([
        { type: "postback", label: "✓ ยืนยัน", data: buildPostbackData("confirm", expense.id), displayText: "ยืนยันรายการ" },
        { type: "postback", label: "✎ แก้ไข", data: buildPostbackData("edit", expense.id), displayText: "แก้ไขรายการ" },
        danger({ type: "postback", label: "✕ ยกเลิก", data: buildPostbackData("cancel", expense.id), displayText: "ยกเลิกรายการ" }),
      ]),
    },
  };
}

/** The same slip arrived again: show its waiting card, or say it is
 *  already recorded. Nothing new is created either way. */
export function resentReceiptMessage(expense: Expense): LineMessage {
  if (expense.status === "pending") {
    return pendingReviewMessage(expense, { resent: true });
  }
  return noticeMessage({
    tone: "info",
    icon: "📄",
    title: "สลิปนี้บันทึกไปแล้ว",
    body: [
      flexAmount(baht(expense.amount), FLEX.ink),
      flexDivider(),
      flexRow("ร้านค้า", expense.merchantName ?? expense.category),
      flexRow("วันที่", formatThaiDate(expense.expenseDate)),
      flexNote("ระบบไม่ได้บันทึกซ้ำ"),
    ],
  });
}

/** OCR ran but the amount was unreadable — nothing was created. */
export function amountUnreadableMessage(): LineMessage {
  return {
    type: "flex",
    altText: "อ่านยอดรวมจากสลิปไม่ได้ — ยังไม่ได้บันทึกรายการ",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.amber, "🧾 อ่านยอดรวมจากสลิปไม่ได้"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: "ระบบยังไม่ได้บันทึกรายการ (ไม่ใช้ยอด 0 แทน)", size: "sm", color: FLEX.ink, wrap: true },
          flexDivider(),
          { type: "text", text: "พิมพ์ยอดเองด้วยรูปแบบ /expense <ยอด> <หมวด> [ร้าน]", size: "sm", color: FLEX.slate, wrap: true },
        ],
      },
      footer: flexButtons([
        { type: "message", label: "พิมพ์เองเลย: /expense 185 อาหาร ร้านกาแฟ", text: "/expense 185 อาหาร ร้านกาแฟ" },
      ]),
    },
  };
}

/** OCR provider failed entirely — nothing was created. */
export function ocrFailedMessage(): LineMessage {
  return noticeMessage({
    tone: "error",
    icon: "🧾",
    title: "อ่านสลิปไม่สำเร็จในขณะนี้",
    body: [flexLine("กรุณาลองส่งรูปใหม่อีกครั้ง หรือพิมพ์รายการด้วยตัวเอง")],
    buttons: [{ type: "message", label: "พิมพ์เองเลย: อาหาร 120", text: "อาหาร 120" }],
  });
}

/** The image content was not a supported type. */
export function invalidImageTypeMessage(): LineMessage {
  return noticeMessage({
    tone: "warning",
    icon: "🖼",
    title: "ไฟล์รูปนี้ไม่รองรับ",
    body: [
      flexLine("รองรับเฉพาะรูป JPG, PNG หรือ WEBP เท่านั้น"),
      flexNote("กรุณาส่งรูปใบเสร็จใหม่อีกครั้ง"),
    ],
  });
}

// ---------- Review actions ----------

/** Final card after a successful confirm. */
export function expenseConfirmedMessage(expense: Expense, appUrl?: string): LineMessage {
  return {
    type: "flex",
    altText: "บันทึกรายจ่ายแล้ว",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "✅ บันทึกรายจ่ายแล้ว", formatThaiDate(expense.expenseDate)),
      ...(appUrl ? { hero: expenseHero(appUrl) } : {}),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(`−${baht(expense.amount)}`, FLEX.coral),
          flexDivider(),
          flexRow("ร้านค้า", expense.merchantName ?? "-"),
          flexRow("หมวดหมู่", expense.category),
          flexRow("สถานะ", "ยืนยันแล้ว", FLEX.emeraldInk),
        ],
      },
    },
  };
}

/** Final card after a cancellation — the row is kept, never deleted. */
export function expenseCancelledMessage(expense: Expense): LineMessage {
  return {
    type: "flex",
    altText: "ยกเลิกรายการแล้ว",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.slate, "🚫 ยกเลิกรายการแล้ว", formatThaiDate(expense.expenseDate)),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(baht(expense.amount), FLEX.slate),
          flexDivider(),
          flexRow("ร้านค้า", expense.merchantName ?? "-"),
          flexRow("สถานะ", "ยกเลิก (ประวัติยังถูกเก็บไว้)", FLEX.slate),
        ],
      },
    },
  };
}

/** Card after a successful edit — still pending, buttons back. */
export function expenseEditedMessage(expense: Expense): LineMessage {
  return {
    type: "flex",
    altText: "แก้ไขรายการแล้ว — ยังรอตรวจสอบ",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.amber, "✎ แก้ไขรายการแล้ว — ยังรอตรวจสอบ", formatThaiDate(expense.expenseDate)),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(baht(expense.amount), FLEX.ink),
          flexDivider(),
          flexRow("ร้านค้า", expense.merchantName ?? "-"),
          flexRow("หมวดหมู่", expense.category),
          flexRow("สถานะ", "รอตรวจสอบ", FLEX.amber),
          { type: "text", text: "กดปุ่มด้านล่างเพื่อยืนยันหรือยกเลิกรายการนี้", size: "xs", color: FLEX.slate, wrap: true, margin: "md" },
        ],
      },
      footer: flexButtons([
        { type: "postback", label: "✓ ยืนยัน", data: buildPostbackData("confirm", expense.id), displayText: "ยืนยันรายการ" },
        danger({ type: "postback", label: "✕ ยกเลิก", data: buildPostbackData("cancel", expense.id), displayText: "ยกเลิกรายการ" }),
      ]),
    },
  };
}

/** /pending — every pending item as its own swipeable card with the
 *  confirm/edit/cancel buttons back on it. */
export function pendingListMessage(expenses: Expense[]): LineMessage {
  if (expenses.length === 0) {
    return {
      type: "flex",
      altText: "ไม่มีรายการรอตรวจสอบ",
      contents: {
        type: "bubble",
        header: flexHeader(FLEX.emerald, "✅ ไม่มีรายการรอตรวจสอบ"),
        body: {
          type: "box",
          layout: "vertical",
          spacing: "sm",
          contents: [
            { type: "text", text: "สลิปทุกใบถูกตรวจสอบแล้ว — ส่งรูปใบเสร็จมาเพิ่มได้เลยเมื่อไหร่ก็ได้", size: "sm", color: FLEX.slate, wrap: true },
          ],
        },
      },
    };
  }

  const bubbles: FlexBubble[] = expenses.map((expense, index) => ({
    type: "bubble",
    header: flexHeader(FLEX.amber, `⏳ รอตรวจสอบ (${index + 1}/${expenses.length})`, formatThaiDate(expense.expenseDate)),
    body: {
      type: "box",
      layout: "vertical",
      spacing: "10px",
      contents: [
        flexAmount(baht(expense.amount), FLEX.ink),
        flexDivider(),
        flexRow("ร้านค้า", expense.merchantName ?? "-"),
        flexRow("หมวดหมู่", expense.category),
        ...(expense.paymentMethod ? [flexRow("วิธีชำระเงิน", expense.paymentMethod)] : []),
        ...(expense.source === "line_receipt" && expense.aiConfidence != null
          ? [flexRow("ความมั่นใจ (AI)", percent(expense.aiConfidence), FLEX.slate)]
          : []),
      ],
    },
    footer: flexButtons([
      { type: "postback", label: "✓ ยืนยัน", data: buildPostbackData("confirm", expense.id), displayText: "ยืนยันรายการ" },
      { type: "postback", label: "✎ แก้ไข", data: buildPostbackData("edit", expense.id), displayText: "แก้ไขรายการ" },
      danger({ type: "postback", label: "✕ ยกเลิก", data: buildPostbackData("cancel", expense.id), displayText: "ยกเลิกรายการ" }),
    ]),
  }));

  return {
    type: "flex",
    altText: `มีรายการรอตรวจสอบ ${expenses.length} รายการ`,
    contents: { type: "carousel", contents: bubbles },
  };
}

/** How to edit — the template as a card, with a ready-to-send
 *  example button so editing is taps, not typing a uuid. */
export function editPromptMessage(expense: Expense): LineMessage {
  return {
    type: "flex",
    altText: "แก้ไขรายการด้วยการพิมพ์ข้อความ",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.amber, "✎ วิธีแก้ไขรายการ"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: `/edit ${expense.id} <ยอด> <หมวด> [ร้าน]`, size: "sm", color: FLEX.ink, wrap: true },
          flexDivider(),
          flexRow("ยอดปัจจุบัน", baht(expense.amount)),
          flexRow("หมวดปัจจุบัน", expense.category),
          flexRow("ร้านปัจจุบัน", expense.merchantName ?? "-"),
          flexNote("แก้ได้เฉพาะ ยอด · หมวด · ร้าน (แก้แล้วยังรอตรวจสอบเหมือนเดิม)"),
        ],
      },
      footer: flexButtons([
        { type: "message", label: "ตัวอย่าง: แก้เป็น ฿200 อาหาร", text: `/edit ${expense.id} 200 อาหาร ร้านใหม่` },
      ]),
    },
  };
}

/** Malformed /edit message. */
export function invalidEditUsageMessage(): LineMessage {
  return noticeMessage({
    tone: "info",
    icon: "💬",
    title: "รูปแบบแก้ไขไม่ถูกต้อง",
    body: [
      flexLine("ใช้ /edit <id> <ยอด> <หมวด> [ร้าน]"),
      flexNote("ง่ายกว่า: กดปุ่ม ✎ แก้ไข บนการ์ดรายการ ระบบจะเตรียมคำสั่งพร้อม id ให้"),
    ],
    buttons: [PENDING_BUTTON],
  });
}

/** Wrong id OR not the owner — indistinguishable by design. */
export function expenseNotFoundMessage(): LineMessage {
  return noticeMessage({
    tone: "warning",
    icon: "🔍",
    title: "ไม่พบรายการนี้",
    body: [flexNote("หรือไม่ใช่รายการของคุณ")],
    buttons: [PENDING_BUTTON],
  });
}

/** Someone (or an earlier tap) already transitioned the expense. */
export function expenseAlreadyActionedMessage(): LineMessage {
  return noticeMessage({
    tone: "info",
    icon: "ℹ️",
    title: "รายการนี้ถูกดำเนินการไปแล้ว",
    body: [flexNote("ยืนยันหรือยกเลิกไปก่อนหน้านี้แล้ว ไม่มีอะไรเปลี่ยน")],
    buttons: [PENDING_BUTTON],
  });
}

// ---------- UX round: menu / help / summary / bills / income / notify ----------

/** Full usage guide — a swipeable carousel, one topic per card. */
export function helpMessage(appUrl: string): LineMessage {
  const card = (
    title: string,
    lines: string[],
    buttons: FlexAction[] = []
  ): FlexBubble => ({
    type: "bubble",
    header: flexHeader(FLEX.emerald, title),
    body: {
      type: "box",
      layout: "vertical",
      spacing: "10px",
      contents: [
        { type: "text", text: lines.join("\n"), size: "sm", color: FLEX.ink, wrap: true },
      ],
    },
    ...(buttons.length ? { footer: flexButtons(buttons) } : {}),
  });

  return {
    type: "flex",
    altText: "📖 วิธีใช้งาน — เลื่อนดูการ์ด",
    contents: {
      type: "carousel",
      contents: [
        card(
          "📖 วิธีใช้งาน (1/4)",
          ["บันทึกรายจ่ายด้วยข้อความ ยืนยันทันที:", "• /expense 120 อาหาร ร้านกาแฟ", "• อาหาร 120"],
          [
            { type: "message", label: "ลองเลย: อาหาร 120", text: "อาหาร 120" },
            { type: "message", label: "ลองเลย: /expense 120 อาหาร ร้านกาแฟ", text: "/expense 120 อาหาร ร้านกาแฟ" },
          ]
        ),
        card(
          "💰 รายรับ และสลิป (2/4)",
          ["บันทึกรายรับ:", "• /income 45000 เงินเดือน", "", "ส่งรูปใบเสร็จ/สลิปมาได้เลย — ระบบอ่านแล้วให้กดยืนยัน"],
          [{ type: "message", label: "ลองเลย: /income 45000 เงินเดือน", text: "/income 45000 เงินเดือน" }]
        ),
        card(
          "⚡ คำสั่งอื่น ๆ (3/4)",
          [
            "• /summary — สรุปเดือนนี้",
            "• /bills — บิลใกล้ถึงกำหนด",
            "• /pending — สลิป/รายการที่รอตรวจสอบ",
            "• /edit <id> <ยอด> <หมวด> [ร้าน] — แก้ไขรายการที่รอตรวจสอบ",
            "• /notify — ดู/ตั้งค่าการแจ้งเตือน",
            "• /link <รหัส> — เชื่อมบัญชีกับเว็บ",
          ],
          [
            { type: "message", label: "ดูสรุปเดือนนี้", text: "/summary" },
            { type: "message", label: "ดูสลิปรอตรวจ", text: "/pending" },
          ]
        ),
        card(
          "🖥 เว็บแอป (4/4)",
          ["ดูข้อมูลทั้งหมดบนหน้าเว็บ หรือกดปุ่มที่แถบเมนูด้านล่างแทนก็ได้"],
          appUrl
            ? [{ type: "uri", uri: appUrl, label: "เปิดเว็บแอป" }]
            : []
        ),
      ],
    },
  };
}

/** Menu tap → guide the user into the matching message format. */
export function addExpensePromptMessage(): LineMessage {
  return {
    type: "flex",
    altText: "กรอกรายจ่ายจากข้อความเลย",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "🧾 กรอกรายจ่ายจากข้อความเลย"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: "/expense <ยอด> <หมวด> [ร้าน]", size: "sm", color: FLEX.ink, wrap: true },
          { type: "text", text: "หรือแบบสั้น: อาหาร 120", size: "sm", color: FLEX.slate, wrap: true },
          flexDivider(),
          flexNote("ส่งรูปสลิปมาก็ได้ ระบบจะอ่านให้แล้วรอคุณยืนยัน"),
        ],
      },
      footer: flexButtons([
        { type: "message", label: "ลองเลย: อาหาร 120", text: "อาหาร 120" },
        { type: "message", label: "ลองเลย: /expense 120 อาหาร ร้านกาแฟ", text: "/expense 120 อาหาร ร้านกาแฟ" },
      ]),
    },
  };
}

/** Menu tap → income format guide. */
export function addIncomePromptMessage(): LineMessage {
  return {
    type: "flex",
    altText: "กรอกรายรับจากข้อความเลย",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "💰 กรอกรายรับจากข้อความเลย"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: "/income <ยอด> <ประเภท> [โน้ต]", size: "sm", color: FLEX.ink, wrap: true },
          flexDivider(),
          flexNote("ประเภทที่รองรับ: เงินเดือน, โบนัส, ฟรีแลนซ์, ขายของ, ดอกเบี้ย/เงินปันผล, อื่น ๆ"),
        ],
      },
      footer: flexButtons([
        { type: "message", label: "ลองเลย: /income 45000 เงินเดือน", text: "/income 45000 เงินเดือน" },
      ]),
    },
  };
}

/** Empty-state rule: no data is shown as no data — never fake zeros
 *  dressed up as a summary. */
export function summaryMessage(snap: FinanceSnapshot, appUrl?: string): LineMessage {
  const monthLabel = `สรุปเดือน${formatMonthLabel(snap.monthStart.slice(0, 7))}`;
  const hasAny =
    snap.monthlyIncome !== 0 || snap.monthlyExpense !== 0 ||
    snap.pendingExpenses.length > 0;

  if (!hasAny) {
    return {
      type: "flex",
      altText: monthLabel,
      contents: {
        type: "bubble",
        header: flexHeader(FLEX.emerald, `📊 ${monthLabel}`),
        body: {
          type: "box",
          layout: "vertical",
          spacing: "sm",
          contents: [
            { type: "text", text: "ยังไม่มีข้อมูลในเดือนนี้", size: "md", weight: "bold", color: FLEX.ink },
            { type: "text", text: "เริ่มบันทึกด้วยข้อความ เช่น อาหาร 120 หรือส่งรูปสลิปมาได้เลย", size: "sm", color: FLEX.slate, wrap: true, margin: "md" },
          ],
        },
      },
    };
  }

  const rows: FlexComponent[] = [
    flexRow("รายรับ", `+${baht(snap.monthlyIncome)}`, FLEX.emeraldInk),
    flexRow("รายจ่าย (ยืนยันแล้ว)", `−${baht(snap.monthlyExpense)}`, FLEX.coral),
    flexDivider(),
    { type: "text", text: "คงเหลือจากรายการ", size: "sm", color: FLEX.slate },
    flexAmount(baht(snap.monthlyBalance), FLEX.ink),
  ];

  if (snap.pendingExpenses.length > 0) {
    rows.push(flexDivider(), flexRow("รอตรวจสอบ", `${snap.pendingExpenses.length} รายการ`, FLEX.amber));
  }

  if (snap.safeToSpend) {
    const status =
      snap.safeToSpend.status === "safe"
        ? "ปลอดภัย"
        : snap.safeToSpend.status === "caution"
          ? "ควรระวัง"
          : "เสี่ยงเกินงบ";
    rows.push(
      flexDivider(),
      flexRow(
        `ใช้ได้สบาย ๆ (${status})`,
        baht(snap.safeToSpend.safeToSpend),
        snap.safeToSpend.status === "safe" ? FLEX.emeraldInk : FLEX.amber
      )
    );
  } else {
    rows.push(
      flexDivider(),
      { type: "text", text: "ยังไม่ได้ตั้งค่า Safe to Spend (ตั้งได้บนหน้าเว็บ → การตั้งค่าทางการเงิน)", size: "xs", color: FLEX.slate, wrap: true }
    );
  }

  const footer = appUrl
    ? flexButtons([{ type: "uri", uri: appUrl, label: "เปิดเว็บแอป" }])
    : undefined;

  return {
    type: "flex",
    altText: monthLabel,
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, `📊 ${monthLabel}`),
      body: { type: "box", layout: "vertical", spacing: "10px", contents: rows },
      ...(footer ? { footer } : {}),
    },
  };
}

/** Upcoming bills list — empty state included. */
/** "บันทึกจ่าย" for one bill occurrence (handled by the bill-pay postback). */
function billPayAction(bill: UpcomingBill): FlexAction {
  return {
    type: "postback",
    label: "✓ บันทึกจ่าย",
    data: buildBillPayPostbackData(bill.id, bill.nextDueDate),
    displayText: `จ่าย${bill.name}แล้ว`,
  };
}

export function billsMessage(bills: UpcomingBill[]): LineMessage {
  if (bills.length === 0) {
    return noticeMessage({
      tone: "success",
      icon: "🔔",
      title: "ไม่มีบิลที่กำลังจะถึงกำหนด",
      body: [flexNote("เพิ่มบิลรายเดือนได้บนหน้าเว็บ → บิลรายเดือน")],
    });
  }
  const rows: FlexComponent[] = [];
  bills.forEach((bill, index) => {
    if (index > 0) rows.push(flexDivider());
    const when =
      bill.daysUntil === 0
        ? "ครบกำหนดวันนี้"
        : `${formatDueIn(bill.daysUntil)} (${formatThaiDate(bill.nextDueDate)})`;
    rows.push({
      type: "box",
      layout: "horizontal",
      contents: [
        {
          type: "box",
          layout: "vertical",
          flex: 1,
          contents: [
            { type: "text", text: bill.name, size: "md", weight: "bold", color: FLEX.ink, wrap: true },
            { type: "text", text: when, size: "xs", color: bill.daysUntil <= 0 ? FLEX.coral : FLEX.amber, margin: "3px" },
          ],
        },
        { type: "text", text: baht(bill.amount), size: "md", weight: "bold", color: FLEX.ink, align: "end", gravity: "center" },
      ],
    });
    rows.push(primaryButton(billPayAction(bill)));
  });
  return {
    type: "flex",
    altText: "บิลใกล้ถึงกำหนด",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.amber, "🔔 บิลใกล้ถึงกำหนด"),
      body: { type: "box", layout: "vertical", spacing: "14px", contents: rows },
    },
  };
}

/** Income saved card. */
export function incomeSavedMessage(income: Income, appUrl?: string): LineMessage {
  const footer = appUrl
    ? flexButtons([{ type: "uri", uri: `${appUrl}/incomes`, label: "ดูรายรับทั้งหมด" }])
    : undefined;
  return {
    type: "flex",
    altText: "บันทึกรายรับแล้ว",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "💰 บันทึกรายรับแล้ว", formatThaiDate(income.incomeDate)),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(`+${baht(income.amount)}`, FLEX.emeraldInk),
          flexDivider(),
          flexRow("ประเภท", income.incomeType),
        ],
      },
      ...(footer ? { footer } : {}),
    },
  };
}

/** Malformed /income. */
export function incomeUsageMessage(): LineMessage {
  return {
    type: "flex",
    altText: "รูปแบบรายรับไม่ถูกต้อง",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.slate, "💬 รูปแบบรายรับไม่ถูกต้อง"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: "ใช้ /income <ยอด> <ประเภท> [โน้ต]", size: "sm", color: FLEX.ink, wrap: true },
          flexNote("ประเภท: เงินเดือน, โบนัส, ฟรีแลนซ์, ขายของ, ดอกเบี้ย/เงินปันผล, อื่น ๆ"),
        ],
      },
      footer: flexButtons([
        { type: "message", label: "ลองเลย: /income 45000 เงินเดือน", text: "/income 45000 เงินเดือน" },
      ]),
    },
  };
}

function notifySwitchRows(prefs: LineNotificationPrefs): FlexComponent[] {
  return [
    flexRow("🔔 บิลใกล้ถึงกำหนด", prefs.billsEnabled ? "เปิด" : "ปิด", prefs.billsEnabled ? FLEX.emeraldInk : FLEX.slate),
    flexRow("⏰ เตือนสลิปที่รอตรวจสอบ", prefs.pendingEnabled ? "เปิด" : "ปิด", prefs.pendingEnabled ? FLEX.emeraldInk : FLEX.slate),
  ];
}

/** /notify — current switches. */
export function notifyStatusMessage(
  prefs: LineNotificationPrefs
): LineMessage {
  return {
    type: "flex",
    altText: "🔔 การแจ้งเตือน",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "🔔 การแจ้งเตือน"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          ...notifySwitchRows(prefs),
          flexDivider(),
          flexNote("ตั้งค่าอีก 3 อย่าง (สรุปรายวัน/รายเดือน/เตือนงบ) ได้บนหน้าเว็บ → การตั้งค่าการแจ้งเตือน"),
        ],
      },
      footer: flexButtons([
        { type: "message", label: "เปิด/ปิดทั้งหมด: /notify on", text: "/notify on" },
        { type: "message", label: "เช่น /notify bills off", text: "/notify bills off" },
      ]),
    },
  };
}

/** After a successful switch change. */
export function notifyUpdatedMessage(
  prefs: LineNotificationPrefs
): LineMessage {
  return {
    type: "flex",
    altText: "ตั้งค่าการแจ้งเตือนแล้ว",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "✅ ตั้งค่าการแจ้งเตือนแล้ว"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: notifySwitchRows(prefs),
      },
    },
  };
}

/** Malformed /notify. */
export function notifyUsageMessage(): LineMessage {
  return {
    type: "flex",
    altText: "รูปแบบ /notify ไม่ถูกต้อง",
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.slate, "💬 รูปแบบ /notify ไม่ถูกต้อง"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "8px",
        contents: [
          { type: "text", text: "ใช้ /notify ดูสถานะ หรือ /notify <เป้าหมาย> on|off", size: "sm", color: FLEX.ink, wrap: true },
        ],
      },
      footer: flexButtons([
        { type: "message", label: "ดูสถานะ: /notify", text: "/notify" },
      ]),
    },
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
}): LineMessage {
  return {
    type: "flex",
    altText: `สรุปประจำวัน — รายจ่ายวันนี้ ${baht(input.todayTotal)}`,
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "📊 สรุปประจำวัน", formatThaiDate(input.dateISO)),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: "รายจ่ายวันนี้", size: "sm", color: FLEX.slate },
          flexAmount(baht(input.todayTotal), FLEX.coral),
          { type: "text", text: `${input.todayCount} รายการ`, size: "xs", color: FLEX.slate },
          flexDivider(),
          flexRow("รายจ่ายเดือนนี้", baht(input.monthTotal)),
          flexRow("รอตรวจสอบ", `${input.pendingCount} รายการ`, input.pendingCount > 0 ? FLEX.amber : FLEX.slate),
        ],
      },
      ...(input.appUrl.trim() ? { footer: flexButtons([{ type: "uri", uri: dashboardLink(input.appUrl), label: "ดูรายละเอียด" }]) } : {}),
    },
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
}): LineMessage {
  const label = `สรุปเดือน${formatMonthLabel(input.monthKey)}`;
  return {
    type: "flex",
    altText: label,
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, `📊 ${label}`),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexRow("รายรับ", `+${baht(input.income)}`, FLEX.emeraldInk),
          flexRow("รายจ่าย", `−${baht(input.expense)}`, FLEX.coral),
          flexDivider(),
          { type: "text", text: "คงเหลือจากรายการที่บันทึก", size: "sm", color: FLEX.slate },
          flexAmount(baht(input.balance), FLEX.ink),
          flexDivider(),
          flexRow("หมวดหมู่ที่ใช้มากที่สุด", input.topCategory ? `${input.topCategory.category} (${baht(input.topCategory.total)})` : "-"),
          flexRow("จำนวนรายการ", `${input.entryCount} รายการ`),
        ],
      },
      ...(input.appUrl.trim() ? { footer: flexButtons([{ type: "uri", uri: dashboardLink(input.appUrl), label: "ดูรายละเอียด" }]) } : {}),
    },
  };
}

/** One push per bill inside the 3-day lead window. */
export function billReminderMessage(
  bill: UpcomingBill,
  appUrl: string
): LineMessage {
  const dueToday = bill.daysUntil === 0;
  const when = dueToday
    ? "ครบกำหนดวันนี้"
    : `ครบกำหนด ${formatThaiDate(bill.nextDueDate)} (เหลืออีก ${bill.daysUntil} วัน)`;
  return {
    type: "flex",
    altText: `บิลใกล้ครบกำหนด: ${bill.name} ${baht(bill.amount)}`,
    contents: {
      type: "bubble",
      header: flexHeader(dueToday ? FLEX.coral : FLEX.amber, "🔔 บิลใกล้ครบกำหนด", when),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: bill.name, size: "md", weight: "bold", color: FLEX.ink, wrap: true },
          flexAmount(baht(bill.amount), FLEX.ink),
        ],
      },
      footer: flexButtons([
        billPayAction(bill),
        ...(appUrl.trim()
          ? [{ type: "uri" as const, uri: dashboardLink(appUrl, "/bills"), label: "ดูบิลทั้งหมด" }]
          : []),
      ]),
    },
  };
}

/** A bill occurrence was recorded as paid from the LINE button. */
export function billPaidMessage(expense: Expense, dueDate: string): LineMessage {
  return {
    type: "flex",
    altText: `บันทึกจ่ายบิลแล้ว: ${expense.merchantName ?? expense.category} ${baht(expense.amount)}`,
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.emerald, "✅ บันทึกจ่ายบิลแล้ว", `งวด ${formatThaiDate(dueDate)}`),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          { type: "text", text: expense.merchantName ?? expense.category, size: "md", weight: "bold", color: FLEX.ink, wrap: true },
          flexAmount(`−${baht(expense.amount)}`, FLEX.coral),
          flexDivider(),
          flexRow("หมวดหมู่", expense.category),
          flexRow("บันทึกเป็นรายจ่ายวันที่", formatThaiDate(expense.expenseDate)),
        ],
      },
    },
  };
}

export function billAlreadyPaidMessage(): LineMessage {
  return noticeMessage({
    tone: "success",
    icon: "✅",
    title: "บิลงวดนี้บันทึกว่าจ่ายแล้ว",
    body: [flexNote("ระบบไม่ได้บันทึกซ้ำ")],
  });
}

export function billNotFoundMessage(): LineMessage {
  return noticeMessage({
    tone: "warning",
    icon: "🔍",
    title: "ไม่พบบิลนี้",
    body: [flexNote("อาจถูกลบไปแล้ว")],
    buttons: [{ type: "message", label: "ดูบิลล่าสุด", text: "/bills" }],
  });
}

/** Budget at ≥80% used, or over budget — with a proportional bar. */
export function budgetWarningMessage(input: {
  category: string;
  budgetAmount: number;
  spentAmount: number;
  remainingAmount: number;
  /** true when spent exceeds the budget (not merely close). */
  over: boolean;
  appUrl: string;
}): LineMessage {
  const percentUsed = input.budgetAmount > 0
    ? Math.round((input.spentAmount / input.budgetAmount) * 100)
    : 100;
  const barColor = input.over ? FLEX.coral : FLEX.amber;
  return {
    type: "flex",
    altText: `งบประมาณหมวด ${input.category}: ใช้ไป ${percentUsed}%`,
    contents: {
      type: "bubble",
      header: flexHeader(barColor, input.over ? "🚨 เกินงบประมาณ" : "⚠️ งบใกล้เต็ม", `หมวด ${input.category}`),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(`${percentUsed}%`, barColor),
          flexGauge(percentUsed, barColor),
          flexDivider(),
          flexRow("งบประมาณ", baht(input.budgetAmount)),
          flexRow("ยอดใช้ไป", baht(input.spentAmount)),
          input.over
            ? flexRow("เกินงบไปแล้ว", baht(Math.abs(input.remainingAmount)), FLEX.coral)
            : flexRow("ยอดคงเหลือ", baht(input.remainingAmount), FLEX.emeraldInk),
        ],
      },
      ...(input.appUrl.trim() ? { footer: flexButtons([{ type: "uri", uri: dashboardLink(input.appUrl, "/budgets"), label: "ดูงบประมาณ" }]) } : {}),
    },
  };
}

/** Pending receipts that have waited more than 24 hours — count only. */
export function pendingReminderMessage(
  pendingCount: number,
  appUrl: string
): LineMessage {
  return {
    type: "flex",
    altText: `มีสลิปรอตรวจสอบ ${pendingCount} รายการ`,
    contents: {
      type: "bubble",
      header: flexHeader(FLEX.amber, "⏰ มีสลิปที่รอตรวจสอบ"),
      body: {
        type: "box",
        layout: "vertical",
        spacing: "10px",
        contents: [
          flexAmount(`${pendingCount} รายการ`, FLEX.amber),
          flexNote("ค้างรอตรวจสอบมากกว่า 24 ชั่วโมง — เปิดเว็บเพื่อยืนยันหรือยกเลิกได้เลย"),
        ],
      },
      ...(appUrl.trim() ? { footer: flexButtons([{ type: "uri", uri: dashboardLink(appUrl), label: "ตรวจสอบรายการ" }]) } : {}),
    },
  };
}
