// Command parser tests — Rich Menu postbacks, รายรับ, /notify and
// the simple command probes. Syntax only; rules live in the cores.

import { describe, expect, it } from "vitest";

import {
  isPendingCommand,
  isBillsCommand,
  isIncomeText,
  parseLinkCommand,
  isHelpCommand,
  isSummaryCommand,
  parseIncomeText,
  parseMenuPostbackData,
  parseNotifyCommand,
} from "./parse-commands";

describe("parseMenuPostbackData", () => {
  it("parses every action the Rich Menu sends", () => {
    for (const action of [
      "add_expense",
      "monthly_summary",
      "add_income",
      "upcoming_bills",
      "pending",
      "help",
    ] as const) {
      expect(parseMenuPostbackData(`menu:${action}`)).toBe(action);
    }
  });

  it("rejects foreign or malformed data", () => {
    expect(parseMenuPostbackData("expense:confirm:x")).toBeNull();
    expect(parseMenuPostbackData("menu:open_dashboard")).toBeNull(); // URI action, never a postback
    expect(parseMenuPostbackData("menu")).toBeNull();
    expect(parseMenuPostbackData(null)).toBeNull();
  });
});

describe("parseIncomeText", () => {
  it('parses "รายรับ 45000 เงินเดือน"', () => {
    expect(parseIncomeText("รายรับ 45000 เงินเดือน")).toEqual({
      amount: 45000,
      incomeType: "เงินเดือน",
      note: null,
    });
  });

  it("keeps the optional note and accepts commas", () => {
    expect(parseIncomeText("  รายรับ 1,200 ฟรีแลนซ์ งาน logo ")).toEqual({
      amount: 1200,
      incomeType: "ฟรีแลนซ์",
      note: "งาน logo",
    });
  });

  it("returns null for malformed input", () => {
    for (const text of [
      "รายรับ",
      "รายรับ abc เงินเดือน",
      "รายรับ 45000", // missing type
      "/income 45000 เงินเดือน", // the removed slash form
      "เงินเดือน 45000",
    ]) {
      expect(parseIncomeText(text)).toBeNull();
    }
  });

  it("isIncomeText claims every message whose first word is รายรับ, well-formed or not", () => {
    expect(isIncomeText("รายรับ 45000 เงินเดือน")).toBe(true);
    expect(isIncomeText("รายรับ 45000")).toBe(true);
    expect(isIncomeText("รายรับ")).toBe(true);
    expect(isIncomeText("อาหาร 120")).toBe(false);
    expect(isIncomeText("/income 45000 เงินเดือน")).toBe(false);
    expect(isIncomeText("รายรับเสริม 500 อื่น ๆ")).toBe(false);
  });
});

describe("simple command probes", () => {
  it("recognizes help/summary/bills in both Thai and slash forms", () => {
    expect(isHelpCommand("/help")).toBe(true);
    expect(isHelpCommand("ช่วยเหลือ")).toBe(true);
    expect(isHelpCommand("สวัสดี")).toBe(false);
    expect(isSummaryCommand("/summary")).toBe(true);
    expect(isSummaryCommand("สรุปเดือนนี้")).toBe(true);
    expect(isSummaryCommand("/sum")).toBe(false);
    expect(isBillsCommand("/bills")).toBe(true);
    expect(isBillsCommand("บิลใกล้ถึง")).toBe(true);
  });
});

describe("parseNotifyCommand", () => {
  it("parses status probes", () => {
    expect(parseNotifyCommand("/notify")).toEqual({ kind: "status" });
    expect(parseNotifyCommand("/notify status")).toEqual({ kind: "status" });
    expect(parseNotifyCommand("/notify สถานะ")).toEqual({ kind: "status" });
  });

  it("parses set-all and per-kind switches (Thai kinds included)", () => {
    expect(parseNotifyCommand("/notify off")).toEqual({
      kind: "set",
      target: "all",
      enabled: false,
    });
    expect(parseNotifyCommand("/notify bills on")).toEqual({
      kind: "set",
      target: "bills",
      enabled: true,
    });
    expect(parseNotifyCommand("/notify สลิป off")).toEqual({
      kind: "set",
      target: "pending",
      enabled: false,
    });
  });

  it("returns null for malformed switches", () => {
    expect(parseNotifyCommand("/notify bills maybe")).toBeNull();
    expect(parseNotifyCommand("/notify บางอย่าง on")).toBeNull();
    expect(parseNotifyCommand("notify on")).toBeNull();
  });
});

describe("parseLinkCommand", () => {
  it("parses a 6-digit code", () => {
    expect(parseLinkCommand("/link 123456")).toBe("123456");
    expect(parseLinkCommand("  /LINK 000000  ")).toBe("000000");
  });

  it("rejects wrong arity, non-digits, and short codes", () => {
    expect(parseLinkCommand("/link")).toBeNull();
    expect(parseLinkCommand("/link 12345")).toBeNull();
    expect(parseLinkCommand("/link 1234567")).toBeNull();
    expect(parseLinkCommand("/link abc123")).toBeNull();
    expect(parseLinkCommand("link 123456")).toBeNull();
  });
});

describe("isPendingCommand + menu pending action", () => {
  it("accepts /pending and the Thai aliases", () => {
    expect(isPendingCommand("/pending")).toBe(true);
    expect(isPendingCommand("  สลิปรอตรวจ  ")).toBe(true);
    expect(isPendingCommand("รายการค้าง")).toBe(true);
    expect(isPendingCommand("/pendings")).toBe(false);
    expect(isPendingCommand("/bills")).toBe(false);
  });

  it("parses the menu:pending postback", () => {
    expect(parseMenuPostbackData("menu:pending")).toBe("pending");
  });
});
