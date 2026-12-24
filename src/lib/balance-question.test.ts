import { describe, expect, it } from "vitest";

import { needsBalanceAnswer, savedBalanceAnswer } from "./balance-question";
import type { TransactionAnalysis } from "@/types/finance";

const settings = { balanceSource: "manual" as const, balanceAsOf: "2025-12-24T01:00:00Z" }; // 08:00 on 24 Dec in Bangkok
const entry = { date: "2025-12-24", time: "" };

describe("asking whether an entry is already in the typed balance", () => {
  it("asks only for the day of the balance, and only without a time", () => {
    expect(needsBalanceAnswer(entry, settings)).toBe(true);
    expect(needsBalanceAnswer({ ...entry, date: "2025-12-23" }, settings)).toBe(false);
    expect(needsBalanceAnswer({ ...entry, date: "2025-12-25" }, settings)).toBe(false);
    expect(needsBalanceAnswer({ ...entry, time: "09:30:00" }, settings)).toBe(false);
  });
  it("uses the Bangkok day of the balance", () => {
    expect(needsBalanceAnswer(entry, { ...settings, balanceAsOf: "2025-12-23T17:30:00Z" })).toBe(true);
  });
  it("does not ask without a typed balance", () => {
    expect(needsBalanceAnswer(entry, null)).toBe(false);
    expect(needsBalanceAnswer(entry, { ...settings, balanceSource: "accounts" })).toBe(false);
  });
  it("reads an earlier answer only when it was given for this balance", () => {
    const analysis = { balanceTreatment: "included", balanceAnchor: "2025-12-24T08:00:00+07:00" } as TransactionAnalysis;
    expect(savedBalanceAnswer(analysis, settings)).toBe("included");
    expect(savedBalanceAnswer({ ...analysis, balanceAnchor: "2025-12-24T07:00:00+07:00" }, settings)).toBe("auto");
    expect(savedBalanceAnswer(undefined, settings)).toBe("auto");
  });
});
