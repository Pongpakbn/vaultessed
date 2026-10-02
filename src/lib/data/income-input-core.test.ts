// Income input validation tests — one rule set shared by Discord
// /income and LINE text messages.

import { describe, expect, it } from "vitest";

import { toValidatedIncomeInput } from "./income-input-core";
import { isIncomesError } from "./incomes-core";

const NOW = new Date("2026-10-03T03:00:00.000Z"); // 10:00 Bangkok

describe("toValidatedIncomeInput", () => {
  it("validates and stamps the calling channel's source", () => {
    const input = toValidatedIncomeInput(
      { amount: 45000, incomeType: "เงินเดือน" },
      NOW,
      "line_text"
    );
    expect(input).toEqual({
      amount: 45000,
      incomeDate: "2026-10-03", // Bangkok today
      incomeType: "เงินเดือน",
      note: null,
      source: "line_text",
    });
  });

  it("keeps an explicit real ISO date", () => {
    const input = toValidatedIncomeInput(
      { amount: 500, incomeType: "อื่น ๆ", date: "2026-09-30" },
      NOW,
      "discord_text"
    );
    expect(input.incomeDate).toBe("2026-09-30");
    expect(input.source).toBe("discord_text");
  });

  it("rejects zero/negative/oversized amounts", () => {
    for (const amount of [0, -5, 10_000_001]) {
      expect(() =>
        toValidatedIncomeInput({ amount, incomeType: "เงินเดือน" }, NOW, "line_text")
      ).toThrow(/จำนวนเงิน/);
    }
  });

  it("rejects unknown income types with the allowed list", () => {
    expect(() =>
      toValidatedIncomeInput({ amount: 100, incomeType: "ไม่มีประเภทนี้" }, NOW, "line_text")
    ).toThrow(/ประเภทรายรับไม่ถูกต้อง/);
  });

  it("rejects an impossible date and an over-long note", () => {
    expect(() =>
      toValidatedIncomeInput(
        { amount: 100, incomeType: "อื่น ๆ", date: "2026-02-30" },
        NOW,
        "line_text"
      )
    ).toThrow(/รูปแบบวันที่ไม่ถูกต้อง/);
    expect(() =>
      toValidatedIncomeInput(
        { amount: 100, incomeType: "อื่น ๆ", note: "x".repeat(201) },
        NOW,
        "line_text"
      )
    ).toThrow(/โน้ตยาวเกินไป/);
  });

  it("throws typed IncomesError(invalid_input) — safe to map in adapters", () => {
    try {
      toValidatedIncomeInput({ amount: 0, incomeType: "อื่น ๆ" }, NOW, "line_text");
      expect.unreachable("must throw");
    } catch (error) {
      expect(isIncomesError(error)).toBe(true);
      expect((error as { kind: string }).kind).toBe("invalid_input");
    }
  });
});
