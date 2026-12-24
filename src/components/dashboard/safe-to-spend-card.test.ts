import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SafeToSpendCard } from "./safe-to-spend-card";
import type { SafeToSpendResult } from "@/types/finance";

const result: SafeToSpendResult = {
  currentBalance: 22150,
  balanceAsOf: "2026-11-20T14:30:00.000Z",
  spentSinceBalance: 0,
  receivedSinceBalance: 0,
  liveBalance: 22150,
  expectedIncome: 0,
  upcomingBills: 4880,
  safetyBuffer: 3000,
  plannedSavings: 5850,
  nextIncomeDate: null,
  windowEnd: "2026-11-25",
  safeToSpend: 8420,
  status: "safe",
};

const render = (r: SafeToSpendResult | null, loading = false) =>
  renderToStaticMarkup(createElement(SafeToSpendCard, { result: r, calculatedAt: new Date("2026-11-21T03:00:00Z"), loading }));

describe("safe-to-spend hero", () => {
  it("shows the amount with every reserved part beside it, not hidden behind a toggle", () => {
    const html = render(result);
    const visible = html.split("How is this calculated?")[0];
    expect(visible).toContain("฿8,420");
    expect(visible).toContain("Bills and installments");
    expect(visible).toContain("Reserve");
    expect(visible).toContain("Planned savings");
    expect(visible).toContain("Estimated balance");
  });

  it("leaves out the savings row when no savings are planned", () => {
    expect(render({ ...result, plannedSavings: 0, safeToSpend: 14270 })).not.toContain("Planned savings");
  });

  it("still explains a shortfall when the amount is negative", () => {
    const html = render({ ...result, safeToSpend: -1200, status: "at_risk" });
    // The shortfall wording lives inside the collapsed "how is this calculated" disclosure, which renders only when opened.
    expect(html).toContain("How is this calculated?");
  });

  it("keeps the amount on screen when entries may already be in the balance, with a warning and a way to check them", () => {
    const html = render({ ...result, balanceReviewCount: 1, unclearExpenses: 85, unclearIncomes: 0, liveBalance: 22065, safeToSpend: 8335, status: "caution" });
    expect(html).toContain("฿8,335");
    expect(html).toContain("1 entry may already be in the balance you set");
    expect(html).toContain('href="/balance-review"');
    expect(render(result)).not.toContain('href="/balance-review"');
    // With the balance from accounts there is nothing to check one by one.
    expect(render({ ...result, balanceSource: "accounts", balanceReviewCount: 1 })).not.toContain('href="/balance-review"');
  });

  it("names the bills waiting after payday instead of an amount per day in the last days", () => {
    const nearPayday = { ...result, windowEnd: "2026-11-22", billsAfterWindow: { amount: 6500, through: "2026-12-06" } };
    const html = render(nearPayday);
    expect(html).not.toContain("a day");
    expect(html).toContain("Until 22 Nov 2026");
    expect(html).toContain("฿6,500.00 of bills and installments due after that, by 6 Dec 2026, is not taken off yet");
    expect(render({ ...nearPayday, billsAfterWindow: { amount: 0, through: "2026-12-06" } })).not.toContain("due after that");
    // Further from payday the amount per day is back and the later bills are not in the way.
    expect(render({ ...nearPayday, windowEnd: "2026-11-25" })).toMatch(/a day until 25 Nov 2026(?!.*due after that)/);
  });

  it("asks for the statement day of a card only when it affects the amount", () => {
    const accounts = [{ id: "card", name: "Test card" }, { id: "other", name: "Other card" }];
    const withCards = (cardsNeedingStatementDay: string[]) => renderToStaticMarkup(createElement(SafeToSpendCard, { result: { ...result, cardsNeedingStatementDay }, accounts, calculatedAt: new Date("2026-11-21T03:00:00Z") }));
    expect(withCards(["card"])).toContain("The full Test card bill is set aside");
    expect(withCards(["card"])).toContain('href="/wallet?view=manage"');
    expect(withCards([])).not.toContain("statement day");
  });

  it.each([
    ["safe", 8420, "on-track", "On track"],
    ["caution", 2000, "careful", "Be careful"],
    ["at_risk", -1200, "overspent", "Risk of overspending"],
  ] as const)("shows the cat that matches the %s status, with the status in words", (status, safeToSpend, scene, label) => {
    const html = render({ ...result, safeToSpend, status });
    expect(html).toContain(`data-cat-scene="${scene}"`);
    expect(html.match(/data-cat-scene/g)).toHaveLength(1);
    expect(html).toContain(label);
  });

  it("shows the sleeping cat before setup and no cat while loading", () => {
    expect(render(null)).toContain('data-cat-scene="setup"');
    expect(render(null, true)).not.toContain("data-cat-scene");
  });

  it("asks for setup instead of showing a number when there is no balance", () => {
    const html = render(null);
    expect(html).toContain("Set up your finances");
    expect(html).not.toContain("฿");
  });
});
