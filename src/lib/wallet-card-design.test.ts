import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AllAccountsCard, WalletCard } from "@/components/wallet/wallet-card";
import { CARD_ARTWORKS, CARD_PATTERNS, DEFAULT_CARD_DESIGN, designAccentSlot, resolveCardDesign, type WalletCardDesign } from "./wallet-card-design";
import { cardVariant, type CardAccentSlot } from "./wallet";
import type { FinancialAccount } from "@/types/finance";

describe("saved wallet design", () => {
  it("recovers from missing, malformed and obsolete settings", () => {
    for (const stored of [null, "", "{", "null", "[]", "42", '{"tone":"removed","pattern":"removed","artwork":"removed"}']) {
      expect(resolveCardDesign(stored)).toEqual(DEFAULT_CARD_DESIGN);
    }
  });
  it("preserves valid choices when only one setting becomes obsolete", () => {
    expect(resolveCardDesign('{"tone":"violet","pattern":"retired","artwork":"cat"}')).toEqual({ tone: "violet", pattern: "patches", artwork: "cat" });
  });
  it("round-trips every pattern and artwork choice", () => {
    for (const pattern of CARD_PATTERNS) for (const artwork of CARD_ARTWORKS) {
      const design = { tone: "mint", pattern: pattern.id, artwork: artwork.id };
      expect(resolveCardDesign(JSON.stringify(design))).toEqual(design);
    }
  });
  it("can give all cards one colour or retain their individual colours", () => {
    expect([1, 2, 3, 4, 5, 6].map(slot => designAccentSlot("violet", slot as CardAccentSlot))).toEqual([5, 5, 5, 5, 5, 5]);
    expect(designAccentSlot("auto", 6)).toBe(6);
  });
});

describe("a shared design across arbitrary accounts", () => {
  const design: WalletCardDesign = { tone: "violet", pattern: "waves", artwork: "yarn" };
  const expectSharedDesign = (html: string) => {
    expect(html).toContain('data-card-pattern="waves"');
    expect(html).toContain('data-card-artwork="yarn"');
    expect(html).toContain('data-card-tone="violet"');
    expect(html).toContain('data-illustration="cat-yarn"');
    expect(html).toContain("wallet-card-slot-5");
  };
  it("uses the chosen design for existing and newly added accounts of every kind", () => {
    const kinds: FinancialAccount["kind"][] = ["bank", "credit_card", "cash", "ewallet", "other", undefined];
    for (let index = 0; index < 24; index++) {
      const account: FinancialAccount = { id: `new-account-${index}`, name: `Account ${index}`, kind: kinds[index % kinds.length] };
      const html = renderToStaticMarkup(createElement(WalletCard, {
        account, design, cardStyle: "color",
        summary: { variant: cardVariant(account.kind), balance: 250, owed: 100, statement: null },
      }));
      expectSharedDesign(html);
      expect(html).toContain(account.name);
    }
  });
  it("includes the all-accounts card in the same global design", () => {
    expectSharedDesign(renderToStaticMarkup(createElement(AllAccountsCard, { total: 500, count: 24, design, cardStyle: "color" })));
  });
  it("can remove the illustration for every card, independently of the pattern", () => {
    const html = renderToStaticMarkup(createElement(AllAccountsCard, { total: null, count: 1, design: { ...design, artwork: "none" }, cardStyle: "light" }));
    expect(html).not.toContain("data-illustration=");
    expect(html).toContain('data-card-pattern="waves"');
  });
});
