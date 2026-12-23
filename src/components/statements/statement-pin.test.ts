import { describe, expect, it } from "vitest";

import { applyPinBackspace, applyPinDigit, applyPinPaste, emptyPin, isPinComplete, joinPinDigits } from "./statement-pin";

describe("statement pin helpers", () => {
  it("sets a digit and moves to the next box", () => {
    const r = applyPinDigit(emptyPin(), 2, "5");
    expect(r.digits[2]).toBe("5");
    expect(r.focus).toBe(3);
  });

  it("ignores non-digits and stays on the last box", () => {
    expect(applyPinDigit(emptyPin(), 1, "a")).toMatchObject({ focus: 1 });
    expect(applyPinDigit(emptyPin(), 7, "9").focus).toBe(7);
  });

  it("pastes digits, stripping separators, and focuses the last filled box", () => {
    const r = applyPinPaste(emptyPin(), 0, "01/05/1995");
    expect(joinPinDigits(r.digits)).toBe("01051995");
    expect(r.focus).toBe(7);
    const partial = applyPinPaste(emptyPin(), 0, "0105");
    expect(partial.focus).toBe(3);
    expect(isPinComplete(partial.digits)).toBe(false);
  });

  it("truncates a paste that overflows from the current box", () => {
    const r = applyPinPaste(emptyPin(), 6, "12345");
    expect(r.digits.slice(6)).toEqual(["1", "2"]);
    expect(r.focus).toBe(7);
  });

  it("backspace clears the box, or the previous box when empty", () => {
    const filled = applyPinPaste(emptyPin(), 0, "123").digits;
    expect(applyPinBackspace(filled, 2)).toMatchObject({ focus: 2 });
    const r = applyPinBackspace(filled, 3);
    expect(r.focus).toBe(2);
    expect(r.digits[2]).toBe("");
  });
});
