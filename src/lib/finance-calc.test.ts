// Direct tests for finance-calc — the most widely imported module in
// the app (bill due-date math, month bucketing, totals, chart
// series). Until now it was only covered transitively via
// dashboard-core/safe-to-spend suites.

import { describe, expect, it } from "vitest";

import {
  billDueDatesISO,
  billMonthlyEquivalent,
  categoryTotals,
  countableExpensesInMonth,
  expenseInScope,
  expenseListTotal,
  getBudgetStatus,
  isSameMonth,
  cashFlowSeries,
  dailyExpenseSeries,
  monthlySeries,
  monthKeyOf,
  monthOpeningBalance,
  openingBalanceBefore,
  nextDueDateISO,
  nextMonthStart,
  paydayReceived,
  reportDateForMonth,
  recentMonthOptions,
  sortExpensesByDateDesc,
  toBangkokISODate,
  totalExpenses,
  totalIncomes,
  upcomingBills,
} from "@/lib/finance-calc";
import type { Expense, Income, RecurringBill } from "@/types/finance";

const USER = "user-1";

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: "e1",
    userId: USER,
    amount: 100,
    merchantName: null,
    expenseDate: "2026-09-15",
    category: "อาหาร",
    paymentMethod: null,
    source: "web",
    status: "confirmed",
    note: null,
    createdAt: "2026-09-15T10:00:00.000Z",
    ...overrides,
  };
}

function income(overrides: Partial<Income>): Income {
  return {
    id: "i1",
    userId: USER,
    amount: 1000,
    incomeDate: "2026-09-01",
    incomeType: "เงินเดือน",
    source: "web",
    note: null,
    createdAt: "2026-09-01T10:00:00.000Z",
    ...overrides,
  };
}

function bill(overrides: Partial<RecurringBill>): RecurringBill {
  return {
    id: "b1",
    userId: USER,
    name: "ค่าเช่า",
    amount: 5000,
    frequency: "monthly",
    dueDay: 1,
    dueMonth: null,
    category: "ที่อยู่อาศัย",
    isActive: true,
    ...overrides,
  };
}

describe("month helpers", () => {
  it("historical daily reports include the last day, including leap years", () => {
    const now = new Date("2026-11-02T03:00:00Z");
    const rows = [
      expense({ expenseDate: "2024-02-29", amount: 250 }),
      expense({ expenseDate: "2026-11-01", amount: 900 }),
      expense({ expenseDate: "2024-02-28", status: "pending", amount: 50 }),
    ];
    const reportDate = reportDateForMonth("2024-02-01", now);
    const series = dailyExpenseSeries(rows, reportDate);
    expect(series).toHaveLength(29);
    expect(series.at(-1)).toEqual({ day: 29, date: "2024-02-29", amount: 250 });
    expect(series.reduce((sum, point) => sum + point.amount, 0)).toBe(250);
    expect(cashFlowSeries(0, [], rows, reportDate).at(-1)?.endBalance).toBe(-250);
  });

  it("current reports stop on today's Bangkok date across the UTC boundary", () => {
    const now = new Date("2026-10-31T18:00:00Z");
    expect(reportDateForMonth("2026-11-01", now)).toBe(now);
    expect(dailyExpenseSeries([], reportDateForMonth("2026-11-01", now))).toHaveLength(1);
    expect(toBangkokISODate(reportDateForMonth("2025-12-01", now))).toBe("2025-12-31");
  });

  it("monthKeyOf formats year-month with zero padding", () => {
    expect(monthKeyOf(new Date(2026, 0, 15))).toBe("2026-01");
    expect(monthKeyOf(new Date(2026, 11, 31))).toBe("2026-12");
  });

  it("recentMonthOptions spans 5 back → 1 ahead, newest first", () => {
    const options = recentMonthOptions(new Date(2026, 9, 10)); // Oct 2026
    expect(options).toHaveLength(7);
    expect(options[0]).toBe("2026-11-01"); // newest first
    expect(options[6]).toBe("2026-05-01");
  });

  it("recentMonthOptions rolls over the year boundary", () => {
    const options = recentMonthOptions(new Date(2026, 0, 20)); // Jan 2026
    expect(options[0]).toBe("2026-02-01");
    expect(options[6]).toBe("2025-08-01");
  });

  it("recentMonthOptions can look further back with nothing ahead", () => {
    const options = recentMonthOptions(new Date(2026, 9, 10), { back: 11, ahead: 0 });
    expect(options).toHaveLength(12);
    expect(options[0]).toBe("2026-10-01");
    expect(options[11]).toBe("2025-11-01");
  });

  it("nextMonthStart steps to the first of the next month, across years", () => {
    expect(nextMonthStart("2026-10-01")).toBe("2026-11-01");
    expect(nextMonthStart("2026-12-01")).toBe("2027-01-01");
  });

  it("expenseInScope keeps a month's rows, or every pending row", () => {
    const sep = expense({ expenseDate: "2026-09-30", status: "pending" });
    const oct = expense({ expenseDate: "2026-10-01", status: "confirmed" });
    expect(expenseInScope(sep, "2026-10-01")).toBe(false);
    expect(expenseInScope(oct, "2026-10-01")).toBe(true);
    expect(expenseInScope(sep, "pending")).toBe(true);
    expect(expenseInScope(oct, "pending")).toBe(false);
  });

  it("cashFlowSeries moves one account's balance by its transfers without calling them income or expense", () => {
    const points = cashFlowSeries(1000, [], [], new Date("2026-11-20T05:00:00Z"), [
      { date: "2026-11-03", amount: 500 },
      { date: "2026-11-05", amount: -200 },
      { date: "2026-10-30", amount: 999 },
      { date: "2026-11-25", amount: 999 },
    ]);
    expect(points.map(p => [p.transfer, p.endBalance, p.income, p.expense])).toEqual([[500, 1500, 0, 0], [-200, 1300, 0, 0]]);
  });

  it("openingBalanceBefore makes one account's walk end on its real balance", () => {
    const now = new Date("2026-11-20T05:00:00Z");
    const transfers = [{ date: "2026-11-05", amount: -500 }, { date: "2026-11-25", amount: 9_999 }]; // the second is after today
    const opening = openingBalanceBefore(8_500.1, [], [], now, transfers);
    expect(opening).toBe(9_000.1);
    expect(cashFlowSeries(opening, [], [], now, transfers).at(-1)?.endBalance).toBeCloseTo(8_500.1, 2);
    expect(openingBalanceBefore(1_000, [], [], now)).toBe(1_000);
  });
  it("cashFlowSeries walks the month from its opening balance only", () => {
    const now = new Date("2026-10-10T03:00:00.000Z");
    const incomes = [
      income({ id: "old", incomeDate: "2026-09-01", amount: 99_999 }),
      income({ id: "oct", incomeDate: "2026-10-01", amount: 1_000 }),
    ];
    const expenses = [
      expense({ id: "x", expenseDate: "2026-10-02", amount: 300 }),
      expense({ id: "p", expenseDate: "2026-10-02", amount: 50, status: "pending" }),
    ];
    const series = cashFlowSeries(5_000, incomes, expenses, now);
    expect(series.map((p) => [p.date, p.startBalance, p.endBalance])).toEqual([
      ["2026-10-01", 5_000, 6_000],
      ["2026-10-02", 6_000, 5_700],
    ]);
  });

  it("monthOpeningBalance backs the month's flow out of the live balance", () => {
    const now = new Date("2026-10-10T03:00:00.000Z");
    const incomes = [income({ incomeDate: "2026-10-01", amount: 1_000 })];
    const expenses = [
      expense({ expenseDate: "2026-10-02", amount: 300 }),
      expense({ expenseDate: "2026-10-03", amount: 50, status: "pending" }),
      expense({ expenseDate: "2026-09-30", amount: 70 }),
    ];
    const opening = monthOpeningBalance(5_700, incomes, expenses, now);
    expect(opening).toBe(5_000);
    expect(cashFlowSeries(opening, incomes, expenses, now).at(-1)?.endBalance).toBe(5_700);
  });

  it("isSameMonth compares the YYYY-MM keys", () => {
    const now = new Date(2026, 8, 30);
    expect(isSameMonth("2026-09-01", now)).toBe(true);
    expect(isSameMonth("2026-08-31", now)).toBe(false);
  });
});

describe("totals", () => {
  it("countableExpensesInMonth counts ONLY confirmed rows of the month", () => {
    const rows = [
      expense({ id: "a", amount: 50, expenseDate: "2026-09-01" }),
      expense({ id: "b", amount: 30, status: "pending", expenseDate: "2026-09-02" }),
      expense({ id: "c", amount: 20, status: "cancelled", expenseDate: "2026-09-03" }),
      expense({ id: "d", amount: 10, expenseDate: "2026-08-31" }),
    ];
    const result = countableExpensesInMonth(rows, new Date(2026, 8, 15));
    expect(result.map((r) => r.id)).toEqual(["a"]);
    expect(totalExpenses(result)).toBe(50);
  });

  it("expenseListTotal counts only confirmed rows under the 'all' filter", () => {
    const rows = [
      expense({ id: "a", amount: 1000 }),
      expense({ id: "b", amount: 500, status: "pending" }),
      expense({ id: "c", amount: 200, status: "cancelled" }),
    ];
    expect(expenseListTotal(rows, "all")).toEqual({ status: "confirmed", total: 1000 });
    expect(expenseListTotal(rows, "pending")).toEqual({ status: "pending", total: 500 });
    expect(expenseListTotal(rows, "cancelled")).toEqual({ status: "cancelled", total: 200 });
  });

  it("totalIncomes sums the given rows", () => {
    const rows = [
      income({ id: "a", amount: 100, incomeDate: "2026-09-05" }),
      income({ id: "b", amount: 200, incomeDate: "2026-10-01" }),
    ];
    expect(totalIncomes(rows)).toBe(300);
  });

  it("categoryTotals sums the given rows per category, highest first", () => {
    // Contract: callers pass the rows they want counted (the data
    // layer filters to confirmed-month rows first).
    const rows = [
      expense({ id: "a", amount: 300, category: "อาหาร" }),
      expense({ id: "b", amount: 100, category: "อาหาร" }),
      expense({ id: "c", amount: 500, category: "เดินทาง" }),
    ];
    expect(categoryTotals(rows)).toEqual([
      { category: "เดินทาง", total: 500 },
      { category: "อาหาร", total: 400 },
    ]);
  });
});

describe("bill frequencies", () => {
  it("weekly bills fall on their weekday (1 = Monday … 7 = Sunday)", () => {
    // 2026-10-07 is a Wednesday
    const weekly = bill({ frequency: "weekly", dueDay: 1 });
    expect(billDueDatesISO(weekly, "2026-10-07", "2026-10-31")).toEqual([
      "2026-10-12", "2026-10-19", "2026-10-26",
    ]);
    expect(billDueDatesISO(bill({ frequency: "weekly", dueDay: 7 }), "2026-10-07", "2026-10-11")).toEqual([
      "2026-10-11",
    ]);
  });

  it("yearly bills fall once a year, Feb 29 clamped in common years", () => {
    const yearly = bill({ frequency: "yearly", dueMonth: 2, dueDay: 29 });
    expect(billDueDatesISO(yearly, "2026-10-07", "2028-12-31")).toEqual([
      "2027-02-28", "2028-02-29",
    ]);
    expect(nextDueDateISO(yearly, new Date("2026-10-07T10:00:00+07:00"))).toBe("2027-02-28");
  });

  it("monthly equivalent spreads weekly and yearly amounts", () => {
    expect(billMonthlyEquivalent(bill({ amount: 1200 }))).toBe(1200);
    expect(billMonthlyEquivalent(bill({ frequency: "weekly", amount: 120 }))).toBe(520);
    expect(billMonthlyEquivalent(bill({ frequency: "yearly", dueMonth: 1, amount: 1200 }))).toBe(100);
  });
});

describe("overdue bills", () => {
  const now = new Date("2026-10-07T10:00:00+07:00");

  it("an unpaid occurrence since the bill was created is overdue", () => {
    const b = bill({ dueDay: 5, createdAt: "2026-09-01T00:00:00Z" });
    expect(nextDueDateISO(b, now)).toBe("2026-09-05");
    expect(upcomingBills([b], now)[0].daysUntil).toBe(-32);
  });

  it("paying it moves on to the next occurrence", () => {
    const b = bill({ dueDay: 5, createdAt: "2026-09-01T00:00:00Z", lastPaidDueDate: "2026-10-05" });
    expect(nextDueDateISO(b, now)).toBe("2026-11-05");
  });

  it("occurrences before the bill existed are not overdue", () => {
    const b = bill({ dueDay: 5, createdAt: "2026-10-06T00:00:00Z" });
    expect(nextDueDateISO(b, now)).toBe("2026-11-05");
  });

  it("keeps older unpaid occurrences instead of losing them after 30 days", () => {
    const b = bill({ dueDay: 1, createdAt: "2026-01-01T00:00:00Z" });
    // The original January occurrence is still unpaid.
    expect(nextDueDateISO(b, now)).toBe("2026-01-01");
  });

  it("a bill without a creation time (demo data) is never overdue", () => {
    expect(nextDueDateISO(bill({ dueDay: 5 }), now)).toBe("2026-11-05");
  });
});

describe("bill due dates", () => {
  it("toBangkokISODate formats the BANGKOK calendar date", () => {
    expect(toBangkokISODate(new Date(2026, 8, 5))).toBe("2026-09-05");
  });

  // 00:30 Bangkok on Apr 1 is still Mar 31 in UTC — every helper below
  // must read the Bangkok calendar even when the host runs in UTC
  // (Vercel serverless). Instants carry explicit offsets so the tests
  // pin behavior regardless of the machine running them.
  it("month helpers use the Bangkok day across the UTC midnight boundary", () => {
    const justPastBangkokMidnight = new Date("2026-04-01T00:30:00+07:00"); // 2026-03-31T17:30Z
    expect(monthKeyOf(justPastBangkokMidnight)).toBe("2026-04");
    expect(toBangkokISODate(justPastBangkokMidnight)).toBe("2026-04-01");
    expect(
      recentMonthOptions(justPastBangkokMidnight)[0]
    ).toBe("2026-05-01");
  });

  it("nextDueDateISO uses the Bangkok day across the UTC midnight boundary", () => {
    const justPastBangkokMidnight = new Date("2026-04-01T00:30:00+07:00");
    // Bangkok it is already the 1st: a bill due the 15th is due THIS
    // Bangkok month, not March.
    expect(
      nextDueDateISO(bill({ dueDay: 15 }), justPastBangkokMidnight)
    ).toBe("2026-04-15");
  });

  it("nextDueDateISO stays in the current month when the day is still ahead", () => {
    expect(nextDueDateISO(bill({ dueDay: 20 }), new Date(2026, 8, 10))).toBe(
      "2026-09-20"
    );
  });

  it("nextDueDateISO rolls to next month when the day has passed", () => {
    expect(nextDueDateISO(bill({ dueDay: 5 }), new Date(2026, 8, 10))).toBe(
      "2026-10-05"
    );
  });

  it("nextDueDateISO skips occurrences already marked paid", () => {
    const now = new Date(2026, 8, 10);
    expect(nextDueDateISO(bill({ dueDay: 20, lastPaidDueDate: "2026-09-20" }), now)).toBe(
      "2026-10-20"
    );
    expect(nextDueDateISO(bill({ dueDay: 20, lastPaidDueDate: "2026-08-20" }), now)).toBe(
      "2026-09-20"
    );
  });

  it("nextDueDateISO clamps day 31 to shorter months (Feb → 28/29)", () => {
    // "On/after today": during February, day 31 lands on month-end.
    expect(nextDueDateISO(bill({ dueDay: 31 }), new Date(2027, 1, 10))).toBe(
      "2027-02-28"
    );
    // Leap year: Feb 2028 has 29 days.
    expect(nextDueDateISO(bill({ dueDay: 31 }), new Date(2028, 1, 10))).toBe(
      "2028-02-29"
    );
  });

  it("upcomingBills keeps only active bills, sorted by soonest, capped", () => {
    const rows = [
      bill({ id: "late", dueDay: 28, isActive: false }),
      bill({ id: "far", dueDay: 25 }),
      bill({ id: "soon", dueDay: 11 }),
      bill({ id: "mid", dueDay: 15 }),
    ];
    const result = upcomingBills(rows, new Date(2026, 8, 10), 2);
    expect(result.map((r) => r.id)).toEqual(["soon", "mid"]);
    expect(result[0].daysUntil).toBe(1);
  });
});

describe("budget status thresholds", () => {
  it("splits at 80% and 100%, the warning threshold", () => {
    expect(getBudgetStatus(79.99)).toBe("ok");
    expect(getBudgetStatus(80)).toBe("warning");
    expect(getBudgetStatus(100)).toBe("warning");
    expect(getBudgetStatus(100.01)).toBe("over");
  });
});

describe("sorting", () => {
  it("sortExpensesByDateDesc sorts by date only, newest first, pure", () => {
    // Same-date rows keep their input order (stable sort) — the data
    // layer already orders by created_at before handing rows over.
    const rows = [
      expense({ id: "first", expenseDate: "2026-09-01" }),
      expense({ id: "second", expenseDate: "2026-09-01" }),
      expense({ id: "latest", expenseDate: "2026-09-02" }),
    ];
    const sorted = sortExpensesByDateDesc(rows);
    expect(sorted.map((r) => r.id)).toEqual(["latest", "first", "second"]);
    // pure — the caller's array keeps its order
    expect(rows[0].id).toBe("first");
  });
});

describe("payday cycle chart series", () => {
  it("groups monthlySeries by payday cycle when incomeDay is set", () => {
    const incs = [income({ id: "i1", incomeDate: "2026-11-25", amount: 30000 })];
    const exps = [
      expense({ id: "e1", expenseDate: "2026-11-28", amount: 800 }),
      expense({ id: "e2", expenseDate: "2026-12-05", amount: 200 }),
    ];
    // With incomeDay=25, Nov 25–Dec 24 all belong to the 2026-12 cycle.
    const byCycle = monthlySeries(incs, exps, 25);
    expect(byCycle).toHaveLength(1);
    expect(byCycle[0]).toMatchObject({ monthKey: "2026-12", income: 30000, expense: 1000 });
    // Without incomeDay, Nov and Dec remain separate calendar months.
    expect(monthlySeries(incs, exps).map(p => p.monthKey)).toEqual(["2026-11", "2026-12"]);
  });

  it("slices dailyExpenseSeries and cashFlowSeries by payday cycle when incomeDay is set", () => {
    const now = new Date("2026-12-05T10:00:00+07:00");
    const incs = [income({ id: "i1", incomeDate: "2026-11-25", amount: 10000 })];
    const exps = [
      expense({ id: "e1", expenseDate: "2026-11-28", amount: 800 }),
      expense({ id: "e2", expenseDate: "2026-12-02", amount: 200 }),
    ];
    const daily = dailyExpenseSeries(exps, now, 25, "2026-12-01");
    expect(daily[0].date).toBe("2026-11-25");
    expect(daily.at(-1)!.date).toBe("2026-12-05");
    expect(daily.reduce((s, p) => s + p.amount, 0)).toBe(1000);

    const opening = monthOpeningBalance(15000, incs, exps, now, 25, "2026-12-01");
    expect(opening).toBe(6000); // 15000 - (10000 - 1000)
    const walk = cashFlowSeries(opening, incs, exps, now, [], 25, "2026-12-01");
    expect(walk.map(p => p.date)).toEqual(["2026-11-25", "2026-11-28", "2026-12-02"]);
    expect(walk.at(-1)!.endBalance).toBe(15000);
  });

  it("attributes early Thai holiday salary to the next cycle in monthlySeries and accepts freelance/sales in paydayReceived", () => {
    const incs = [
      income({ id: "nov", incomeDate: "2026-11-25", amount: 45000, incomeType: "เงินเดือน" }),
      income({ id: "dec-early", incomeDate: "2026-12-23", amount: 45000, incomeType: "เงินเดือน" }),
    ];
    const series = monthlySeries(incs, [], 25);
    expect(series.map(p => [p.monthKey, p.income])).toEqual([
      ["2026-12", 45000],
      ["2027-01", 45000],
    ]);

    expect(
      paydayReceived("2026-12-25", 30000, [income({ incomeDate: "2026-12-24", amount: 30000, incomeType: "ฟรีแลนซ์" })], "2026-12-25")
    ).toBe(true);
    // One-off windfalls ("อื่น ๆ") must NOT prematurely cancel expected salary.
    expect(
      paydayReceived("2026-12-25", 30000, [income({ incomeDate: "2026-12-24", amount: 30000, incomeType: "อื่น ๆ" })], "2026-12-25")
    ).toBe(false);
  });
});
