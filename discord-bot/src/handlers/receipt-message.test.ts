// Tests for the pure helpers of the receipt-message handler (guards
// and reply summarizing). The full flow — Discord event, CDN download,
// DM delivery — is exercised end-to-end against real Discord.

import { describe, expect, it } from "vitest";

import {
  RECEIPT_ERROR_REPLY,
  RECEIPT_INVALID_FILE_REPLY,
  RECEIPT_NOT_LINKED_REPLY,
  RECEIPT_RECEIVED_REPLY,
  shouldHandleReceiptMessage,
  summarizeReceiptOutcomes,
  type ReceiptMessageShape,
  type ReceiptOutcome,
} from "./receipt-message";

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
  it("uses the spec's reply for a single received image", () => {
    const outcomes: ReceiptOutcome[] = [
      { status: "received", fileName: "slip.jpg" },
    ];
    expect(summarizeReceiptOutcomes(outcomes)).toBe(RECEIPT_RECEIVED_REPLY);
  });

  it("counts multiple received images", () => {
    const outcomes: ReceiptOutcome[] = [
      { status: "received", fileName: "a.jpg" },
      { status: "received", fileName: "b.png" },
      { status: "received", fileName: "c.webp" },
    ];
    expect(summarizeReceiptOutcomes(outcomes)).toBe(
      "ได้รับรูปสลิปแล้ว 3 รูป — ตอนนี้ระบบยังอยู่ในขั้นเตรียมอ่านข้อมูล"
    );
  });

  it("combines mixed results into one private reply", () => {
    const outcomes: ReceiptOutcome[] = [
      { status: "received", fileName: "ok.jpg" },
      { status: "invalid_file", fileName: "doc.pdf" },
      { status: "download_failed", fileName: "slow.png" },
    ];
    expect(summarizeReceiptOutcomes(outcomes)).toBe(
      [RECEIPT_RECEIVED_REPLY, RECEIPT_INVALID_FILE_REPLY, RECEIPT_ERROR_REPLY].join("\n")
    );
  });

  it("reports only the invalid-file message when everything is rejected", () => {
    const outcomes: ReceiptOutcome[] = [
      { status: "invalid_file", fileName: "doc.pdf" },
      { status: "invalid_file", fileName: null },
    ];
    expect(summarizeReceiptOutcomes(outcomes)).toBe(RECEIPT_INVALID_FILE_REPLY);
  });

  it("keeps the constant texts verbatim from the spec", () => {
    expect(RECEIPT_RECEIVED_REPLY).toBe(
      "ได้รับรูปสลิปแล้ว ตอนนี้ระบบยังอยู่ในขั้นเตรียมอ่านข้อมูล"
    );
    expect(RECEIPT_INVALID_FILE_REPLY).toBe(
      "กรุณาส่งเป็น JPG, PNG หรือ WEBP ขนาดไม่เกิน 10 MB"
    );
    expect(RECEIPT_NOT_LINKED_REPLY).toBe("กรุณาเชื่อม Discord กับ Dashboard ก่อน");
    expect(RECEIPT_ERROR_REPLY).toBe("ไม่สามารถรับรูปได้ กรุณาลองใหม่");
  });
});
