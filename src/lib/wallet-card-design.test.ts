import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AllAccountsCard, WalletCard, WalletCardBack } from "@/components/wallet/wallet-card";
import { CARD_PATTERNS, CARD_PRESETS, CARD_TONES, cardColor, cardDesign, colorLuminance, designColor, presetColor, presetDesign, resolveCardDesigns, type WalletCardDesign } from "./wallet-card-design";
import { CARD_RATIO, cardImage, coverCrop } from "./wallet-card-images";

const fallback = presetDesign(0);
const card = (design: WalletCardDesign, image?: string) => renderToStaticMarkup(createElement(WalletCard, {
  account: { id: "a", name: "Account", kind: "bank" }, design, image, summary: { variant: "debit", balance: 250, owed: null, statement: null },
}));

describe("saved card designs", () => {
  it("recovers from missing and malformed storage", () => {
    for (const stored of [null, "", "{", "null", "[]", "42"]) expect(resolveCardDesigns(stored)).toEqual({});
  });
  it("keeps each card's own choices apart", () => {
    const designs = resolveCardDesigns('{"a":{"tone":"amber"},"b":{"tone":"red","pattern":"none"}}');
    expect(cardDesign(designs, "a", fallback)).toEqual({ ...fallback, tone: "amber" });
    expect(cardDesign(designs, "b", fallback)).toEqual({ ...fallback, tone: "red", pattern: "none" });
    expect(cardDesign(designs, "c", fallback)).toEqual(fallback);
  });
  it("falls back for retired values and ids that name object members", () => {
    expect(cardDesign({ a: { tone: "mint" as never, pattern: "plaid" as never } }, "a", fallback)).toEqual(fallback);
    expect(cardDesign({}, "constructor", fallback)).toEqual(fallback);
  });
  it("drops a saved character from before card images", () => {
    expect(cardDesign(resolveCardDesigns('{"a":{"character":"mei","tone":"red"}}'), "a", fallback)).toEqual({ ...fallback, tone: "red" });
  });
  it("gives eight new cards eight different patterns, then repeats", () => {
    const looks = CARD_PRESETS.map((_, index) => presetDesign(index));
    expect(new Set(looks.map(look => look.pattern)).size).toBe(8);
    expect(presetDesign(CARD_PRESETS.length)).toEqual(presetDesign(0));
    expect(presetDesign(-1)).toEqual(presetDesign(0));
  });
});

describe("the back of a card", () => {
  const account = { id: "a", name: "Account", institution: "Bank", numberLast4: "1234" };
  const back = (summary: Parameters<typeof WalletCardBack>[0]["summary"]) => renderToStaticMarkup(createElement(WalletCardBack, { account, summary, month: { monthlyIncome: 700, monthlyExpense: 300 } }));
  it("shows this month's money on a debit card", () => {
    const html = back({ variant: "debit", balance: 1, owed: null, statement: null });
    expect(html).toContain("Income this month");
    expect(html).toContain("700.00");
    expect(html).toContain("300.00");
  });
  it("shows the cycle of a credit card, or what to set up first", () => {
    const ready = back({ variant: "credit", balance: -500, owed: 500, statement: { status: "ready", statementDate: "2026-12-05", dueDate: "2026-12-25", statementAmount: 500, paid: 0, outstanding: 500 } });
    expect(ready).toContain("Due");
    expect(ready).toContain("500.00");
    expect(back({ variant: "credit", balance: null, owed: null, statement: { status: "needs_setup", missing: ["due_day"] } })).toContain("Payment due day");
  });
});

describe("a card face", () => {
  it("draws every color with every pattern", () => {
    for (const pattern of CARD_PATTERNS) {
      const html = card({ tone: "red", pattern: pattern.id });
      expect(html).toContain("wallet-card-slot-4");
      expect(html.includes(`data-pattern="${pattern.id}"`)).toBe(pattern.id !== "none");
      expect(html).not.toContain("data-card-image");
    }
  });
  it("draws its own image in place of the pattern", () => {
    const html = card({ tone: "red", pattern: "arcs" }, "data:image/webp;base64,AAAA");
    expect(html).toContain("data-card-image");
    expect(html).toContain("data:image/webp;base64,AAAA");
    expect(html).not.toContain('data-pattern="arcs"');
  });
  it("is scoped to the dark tokens in either app theme", () => {
    expect(card(fallback)).toContain('data-brand="default" data-theme="dark"');
    expect(renderToStaticMarkup(createElement(AllAccountsCard, { total: null, count: 1 }))).toContain('data-theme="dark"');
  });
});

describe("custom card colors", () => {
  it("keeps a valid custom color, and remembers it while a preset is chosen", () => {
    expect(cardDesign(resolveCardDesigns('{"a":{"tone":"custom","color":"#12AB34"}}'), "a", fallback)).toEqual({ ...fallback, tone: "custom", color: "#12ab34" });
    expect(cardDesign(resolveCardDesigns('{"a":{"tone":"red","color":"#12ab34"}}'), "a", fallback)).toEqual({ ...fallback, tone: "red", color: "#12ab34" });
  });
  it("falls back to the preset when the saved color is not a color", () => {
    for (const color of [undefined, "", "red", "#fff", "#12ab3", "url(x)", 42]) {
      expect(cardDesign({ a: { tone: "custom", color: color as never } }, "a", fallback)).toEqual(fallback);
    }
  });
  it("draws dark and middle colors as picked", () => {
    for (const color of ["#000000", "#3b82f6", "#7c3aed", "#dc2626"]) expect(cardColor({ ...fallback, tone: "custom", color })).toBe(color);
    expect(cardColor(fallback)).toBeNull();
  });
  it("darkens very light colors to no brighter than the brightest preset, keeping the hue", () => {
    for (const color of ["#ffffff", "#ffff00", "#aaffcc", "#fbbf24"]) {
      const drawn = cardColor({ ...fallback, tone: "custom", color })!;
      expect(colorLuminance(drawn)).toBeLessThanOrEqual(0.58);
      expect(colorLuminance(drawn)).toBeGreaterThan(0.5);
    }
    expect(cardColor({ ...fallback, tone: "custom", color: "#ffffff" })).toMatch(/^#([0-9a-f]{2})\1\1$/);
  });
  it("opens the wheel on a preset card's own color, read from the dark tokens", () => {
    for (const option of CARD_TONES) expect(presetColor(option.id)).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(CARD_TONES.map(option => presetColor(option.id))).size).toBe(CARD_TONES.length);
    expect(designColor({ tone: "violet", pattern: "arcs" })).toBe(presetColor("violet"));
    expect(designColor({ tone: "custom", color: "#12ab34", pattern: "arcs" })).toBe("#12ab34");
  });
  it("puts the custom color on the card face", () => {
    const html = card({ tone: "custom", color: "#12ab34", pattern: "arcs" });
    expect(html).toContain("--wallet-accent:#12ab34");
    expect(html).not.toContain("wallet-card-slot-");
  });
});

describe("card images", () => {
  it("crops the middle of a picture to the card's shape", () => {
    const wide = coverCrop(4000, 1000);
    expect(wide).toEqual({ sx: (4000 - 1000 * CARD_RATIO) / 2, sy: 0, sw: 1000 * CARD_RATIO, sh: 1000 });
    const tall = coverCrop(1000, 3000);
    expect(tall.sx).toBe(0);
    expect(tall.sw / tall.sh).toBeCloseTo(CARD_RATIO);
    expect(tall.sy * 2 + tall.sh).toBeCloseTo(3000);
  });
  it("finds only a card's own image", () => {
    expect(cardImage({ a: "data:x" }, "a")).toBe("data:x");
    expect(cardImage({ a: "data:x" }, "b")).toBeNull();
    expect(cardImage({}, "constructor")).toBeNull();
  });
});
