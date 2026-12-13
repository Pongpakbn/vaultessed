import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AllAccountsCard, WalletCard, WalletCardBack } from "@/components/wallet/wallet-card";
import { CARD_CHARACTERS, CARD_PATTERNS, CARD_PRESETS, characterImage, cardDesign, presetDesign, resolveCardDesigns, type WalletCardDesign } from "./wallet-card-design";

const fallback = presetDesign(0);
const card = (design: WalletCardDesign) => renderToStaticMarkup(createElement(WalletCard, {
  account: { id: "a", name: "Account", kind: "bank" }, design, summary: { variant: "debit", balance: 250, owed: null, statement: null },
}));

describe("saved card designs", () => {
  it("recovers from missing and malformed storage", () => {
    for (const stored of [null, "", "{", "null", "[]", "42"]) expect(resolveCardDesigns(stored)).toEqual({});
  });
  it("keeps each card's own choices apart", () => {
    const designs = resolveCardDesigns('{"a":{"character":"mei"},"b":{"tone":"red","pattern":"none"}}');
    expect(cardDesign(designs, "a", fallback)).toEqual({ ...fallback, character: "mei" });
    expect(cardDesign(designs, "b", fallback)).toEqual({ ...fallback, tone: "red", pattern: "none" });
    expect(cardDesign(designs, "c", fallback)).toEqual(fallback);
  });
  it("falls back for retired values and ids that name object members", () => {
    expect(cardDesign({ a: { character: "cat" as never, tone: "mint" as never } }, "a", fallback)).toEqual(fallback);
    expect(cardDesign({}, "constructor", fallback)).toEqual(fallback);
  });
  it("gives eight new cards eight different heroes and patterns, then repeats", () => {
    const looks = CARD_PRESETS.map((_, index) => presetDesign(index));
    for (const key of ["character", "pattern"] as const) expect(new Set(looks.map(look => look[key])).size).toBe(8);
    expect(presetDesign(CARD_PRESETS.length)).toEqual(presetDesign(0));
    expect(presetDesign(-1)).toEqual(presetDesign(0));
  });
});

describe("the back of a card", () => {
  const account = { id: "a", name: "Account", institution: "Bank", numberLast4: "1234" };
  const back = (summary: Parameters<typeof WalletCardBack>[0]["summary"]) => renderToStaticMarkup(createElement(WalletCardBack, { account, summary, month: { monthlyIncome: 700, monthlyExpense: 300 } }));
  it("shows this month's money on a debit card", () => {
    const html = back({ variant: "debit", balance: 1, owed: null, statement: null });
    expect(html).toContain("รายรับเดือนนี้");
    expect(html).toContain("700.00");
    expect(html).toContain("300.00");
  });
  it("shows the cycle of a credit card, or what to set up first", () => {
    const ready = back({ variant: "credit", balance: -500, owed: 500, statement: { status: "ready", statementDate: "2026-12-05", dueDate: "2026-12-25", statementAmount: 500, paid: 0, outstanding: 500 } });
    expect(ready).toContain("ครบกำหนด");
    expect(ready).toContain("500.00");
    expect(back({ variant: "credit", balance: null, owed: null, statement: { status: "needs_setup", missing: ["due_day"] } })).toContain("วันครบกำหนดชำระ");
  });
});

describe("a card face", () => {
  it("ships a drawing for every character", () => {
    for (const character of CARD_CHARACTERS) {
      const image = characterImage(character.id);
      expect(image === null).toBe(character.id === "none");
      if (image) expect(existsSync(`public${image}`)).toBe(true);
    }
  });
  it("combines any character with any pattern", () => {
    for (const character of CARD_CHARACTERS) for (const pattern of CARD_PATTERNS) {
      const html = card({ character: character.id, tone: "red", pattern: pattern.id });
      expect(html).toContain(`data-card-character="${character.id}"`);
      expect(html).toContain("wallet-card-slot-4");
      expect(html.includes(`data-pattern="${pattern.id}"`)).toBe(pattern.id !== "none");
      expect(html.includes("/card-characters/")).toBe(character.id !== "none");
    }
  });
  it("is scoped to the dark tokens in either app theme", () => {
    expect(card(fallback)).toContain('data-brand="default" data-theme="dark"');
    expect(renderToStaticMarkup(createElement(AllAccountsCard, { total: null, count: 1 }))).toContain('data-theme="dark"');
  });
});
