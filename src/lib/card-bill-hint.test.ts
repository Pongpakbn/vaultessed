import { describe, expect, it } from "vitest";
import { unlinkedCardBills } from "./card-bill-hint";

const bill = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, category: "สาธารณูปโภค", isActive: true, cardAccountId: null, ...extra });

describe("unlinkedCardBills", () => {
  it("finds active bills that look like a card payment and are not linked", () => {
    const found = unlinkedCardBills([bill("1", "ค่าบัตรเครดิต SCB"), bill("2", "ค่าน้ำ"), bill("3", "บัตร KBank", { cardAccountId: "card" }), bill("4", "บัตรเครดิต", { isActive: false }), bill("5", "ค่าไฟ", { category: "ค่าบัตร" })]);
    expect(found.map(b => b.id)).toEqual(["1", "5"]);
  });
});
