// Tests for the pure helpers of the receipt-message handler (guards
// and the issues-only reply summarizing — the success cards live in
// receipt-review.test.ts). The full flow — Discord event, CDN
// download, OCR, DM delivery — is exercised end-to-end.

import { describe, expect, it } from "vitest";

import {
  RECEIPT_AMOUNT_UNREADABLE_REPLY,
  RECEIPT_ERROR_REPLY,
  RECEIPT_INVALID_FILE_REPLY,
  RECEIPT_NOT_LINKED_REPLY,
  shouldHandleReceiptMessage,
  summarizeReceiptOutcomes,
  type ReceiptMessageShape,
  type ReceiptOutcome,
} from "./receipt-message";
import type { Expense } from "../types/finance";

const GUILD = "1555215405331783770";

function message(overrides: Partial<ReceiptMessageShape> = {}): ReceiptMessageShape {
  return {
    authorBot: false,
    inGuild: true,
    guildId: GUILD,
    attachmentCount: 1,
    ...overrides,
  };
}

const EXPENSE: Expense = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "profile-uuid-1",
  amount: 185,
  merchantName: "7-Eleven",
  expenseDate: "2026-10-01",
  category: "อาหาร",
  paymentMethod: "เงินสด",
  source: "discord_receipt",
  status: "pending",
  note: null,
  aiConfidence: 0.92,
  createdAt: "2026-10-02T10:00:00.000Z",
};

// ---------- shouldHandleReceiptMessage ----------

describe("shouldHandleReceiptMessage", () => {
  it("accepts a human's image message in the configured guild", () => {
    expect(shouldHandleReceiptMessage(message(), GUILD)).toBe(true);
  });

  it("ignores bots, plain text, DMs, and other guilds", () => {
    expect(shouldHandleReceiptMessage(message({ authorBot: true }), GUILD)).toBe(false);
    expect(shouldHandleReceiptMessage(message({ attachmentCount: 0 }), GUILD)).toBe(false);
    expect(shouldHandleReceiptMessage(message({ inGuild: false, guildId: null }), GUILD)).toBe(false);
    expect(shouldHandleReceiptMessage(message({ guildId: "999" }), GUILD)).toBe(false);
  });
});

// ---------- summarizeReceiptOutcomes ----------

describe("summarizeReceiptOutcomes", () => {
  it("is empty when every attachment produced a review card", () => {
    const outcomes: ReceiptOutcome[] = [
      { status: "pending_created", fileName: "a.jpg", expense: EXPENSE },
      {
        status: "pending_created",
        fileName: "b.png",
        expense: { ...EXPENSE, amount: 42 },
      },
    ];
    expect(summarizeReceiptOutcomes(outcomes)).toBe("");
  });

  it("combines the problem lines into one private reply", () => {
    const outcomes: ReceiptOutcome[] = [
      { status: "pending_created", fileName: "ok.jpg", expense: EXPENSE },
      { status: "amount_unreadable", fileName: "blurry.jpg" },
      { status: "invalid_file", fileName: "doc.pdf" },
      { status: "ocr_failed", fileName: "x.png" },
    ];
    const summary = summarizeReceiptOutcomes(outcomes);
    // Successes are cards, not part of the issues text.
    expect(summary).not.toContain("7-Eleven");
    expect(summary).toBe(
      [
        RECEIPT_AMOUNT_UNREADABLE_REPLY,
        RECEIPT_INVALID_FILE_REPLY,
        RECEIPT_ERROR_REPLY,
      ].join("\n\n")
    );
  });

  it("keeps the spec's verbatim texts", () => {
    expect(RECEIPT_AMOUNT_UNREADABLE_REPLY).toBe(
      "อ่านจำนวนเงินจากสลิปไม่ได้ กรุณาใช้ /expense เพื่อกรอกข้อมูลเอง"
    );
    expect(RECEIPT_INVALID_FILE_REPLY).toBe(
      "กรุณาส่งเป็น JPG, PNG หรือ WEBP ขนาดไม่เกิน 10 MB"
    );
    expect(RECEIPT_NOT_LINKED_REPLY).toBe("กรุณาเชื่อม Discord กับ Dashboard ก่อน");
    expect(RECEIPT_ERROR_REPLY).toBe("ไม่สามารถรับรูปได้ กรุณาลองใหม่");
  });
});
