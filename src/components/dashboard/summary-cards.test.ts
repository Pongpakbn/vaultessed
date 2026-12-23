import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SummaryCards } from "@/components/dashboard/summary-cards";
import type { MonthFlow } from "@/lib/data/dashboard-core";

const flow = (changeRatio: number | null): MonthFlow => ({
  entryCount: 3,
  previousTotal: 100,
  changeRatio,
});

function render(incomeRatio: number | null, expenseRatio: number | null) {
  return renderToStaticMarkup(
    createElement(SummaryCards, {
      monthIncome: 1000,
      monthExpense: 500,
      monthBalance: 500,
      incomeFlow: flow(incomeRatio),
      expenseFlow: flow(expenseRatio),
    })
  );
}

/** The markup of the card whose label is `label`, up to the next card. */
function cardOf(html: string, label: string) {
  const start = html.indexOf(label);
  const next = html.indexOf("เดือนนี้", start + label.length);
  return html.slice(start, next === -1 ? undefined : next);
}

describe("SummaryCards month change", () => {
  it("colours a rise green on income and red on expense", () => {
    const html = render(0.124, 0.124);
    const income = cardOf(html, "Income this month");
    const expense = cardOf(html, "Expenses this month");
    expect(income).toContain("+12% vs last month");
    expect(income).toContain("text-feedback-success-foreground");
    expect(expense).toContain("+12% vs last month");
    expect(expense).toContain("text-feedback-danger-foreground");
  });

  it("colours a fall red on income and green on expense", () => {
    const html = render(-0.5, -0.5);
    expect(cardOf(html, "Income this month")).toContain("text-feedback-danger-foreground");
    expect(cardOf(html, "Expenses this month")).toContain("text-feedback-success-foreground");
    expect(html).toContain("−50% vs last month");
  });

  it("stays neutral when the month before had nothing to compare", () => {
    const html = render(null, null);
    expect(html).toContain("Nothing last month to compare with");
    expect(cardOf(html, "Income this month")).not.toContain("text-feedback-success-foreground");
    expect(cardOf(html, "Income this month")).not.toContain("text-feedback-danger-foreground");
  });
});
