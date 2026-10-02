// Text parsing tests — syntax only; business rules live in the
// shared cores and are tested in the adapter suite.

import { describe, expect, it } from "vitest";

import { parseAmount, parseEditText, parseExpenseText } from "./parse-text";

const EXPENSE_ID = "22222222-2222-2222-2222-222222222222";

describe("parseExpenseText", () => {
  it('parses "/expense 120 อาหาร ร้านกาแฟ"', () => {
    expect(parseExpenseText("/expense 120 อาหาร ร้านกาแฟ")).toEqual({
      amount: 120,
      category: "อาหาร",
      merchant: "ร้านกาแฟ",
    });
  });

  it("parses /expense without a merchant", () => {
    expect(parseExpenseText("/expense 45.50 เดินทาง")).toEqual({
      amount: 45.5,
      category: "เดินทาง",
      merchant: null,
    });
  });

  it("parses the bare form 'อาหาร 120'", () => {
    expect(parseExpenseText("อาหาร 120")).toEqual({
      amount: 120,
      category: "อาหาร",
      merchant: null,
    });
  });

  it("keeps multi-word merchants as one string", () => {
    expect(parseExpenseText("อาหาร 120 ร้าน กาแฟ มหาชน")).toEqual({
      amount: 120,
      category: "อาหาร",
      merchant: "ร้าน กาแฟ มหาชน",
    });
  });

  it("accepts comma thousands separators in amounts", () => {
    expect(parseExpenseText("/expense 1,250 ช้อปปิ้ง")).toEqual({
      amount: 1250,
      category: "ช้อปปิ้ง",
      merchant: null,
    });
  });

  it("is case-insensitive for the /expense command", () => {
    expect(parseExpenseText("/Expense 99 บิล")).toEqual({
      amount: 99,
      category: "บิล",
      merchant: null,
    });
  });

  it("collapses extra whitespace", () => {
    expect(parseExpenseText("   อาหาร    120   ")).toEqual({
      amount: 120,
      category: "อาหาร",
      merchant: null,
    });
  });

  it("returns null for non-matching syntax", () => {
    for (const text of [
      "hello",
      "อาหาร",
      "/expense",
      "/expense 120", // missing category
      "อาหาร abc", // amount not a number
      "/expense abc อาหาร", // amount not a number
      "อาหาร -5", // negative
      "อาหาร 0", // zero
      "/expense 12.345 อาหาร", // three decimal places
    ]) {
      expect(parseExpenseText(text)).toBeNull();
    }
  });
});

describe("parseEditText", () => {
  it("parses a well-formed edit message", () => {
    expect(
      parseEditText(`/edit ${EXPENSE_ID} 200 อาหาร ร้านใหม่`)
    ).toEqual({
      expenseId: EXPENSE_ID,
      amount: 200,
      category: "อาหาร",
      merchant: "ร้านใหม่",
    });
  });

  it("works without a merchant", () => {
    expect(parseEditText(`/edit ${EXPENSE_ID} 200 อาหาร`)).toEqual({
      expenseId: EXPENSE_ID,
      amount: 200,
      category: "อาหาร",
      merchant: null,
    });
  });

  it("returns null for malformed edits (never reaches the database)", () => {
    for (const text of [
      "/edit",
      "/edit not-a-uuid 200 อาหาร",
      `/edit ${EXPENSE_ID} abc อาหาร`,
      `/edit ${EXPENSE_ID} 200`, // missing category
      `แก้ไข ${EXPENSE_ID} 200 อาหาร`,
    ]) {
      expect(parseEditText(text)).toBeNull();
    }
  });
});

describe("parseAmount", () => {
  it("accepts plain, decimal, and comma forms", () => {
    expect(parseAmount("120")).toBe(120);
    expect(parseAmount("120.50")).toBe(120.5);
    expect(parseAmount("1,200")).toBe(1200);
  });

  it("rejects zero, negatives, and non-numbers", () => {
    for (const raw of ["0", "-5", "abc", "12.345", "1.2.3", ""]) {
      expect(parseAmount(raw)).toBeNull();
    }
  });
});
