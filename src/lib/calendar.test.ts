import { describe, expect, it } from "vitest";
import { availableCalendarYears, buildCycleCalendar, formatCompactBaht } from "./calendar";
import { getPaydayCycleRange } from "./payday-cycle";
import type { UnpaidInstallment } from "./installments";
import type { Expense, Income, RecurringBill } from "@/types/finance";

const expense = (over: Partial<Expense>): Expense => ({
  id: "e", userId: "u", amount: 100, merchantName: "ร้านทดสอบ", expenseDate: "2026-03-10", category: "อาหาร",
  paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "2026-03-10T00:00:00Z", ...over,
});
const income = (over: Partial<Income>): Income => ({
  id: "i", userId: "u", amount: 1000, incomeDate: "2026-03-10", incomeType: "เงินเดือน", source: "web", note: null,
  createdAt: "2026-03-10T00:00:00Z", ...over,
});
const bill = (over: Partial<RecurringBill>): RecurringBill => ({
  id: "b", userId: "u", name: "ค่าเน็ต", amount: 599, frequency: "monthly", dueDay: 15, dueMonth: null, category: "บิล", isActive: true, ...over,
});

/** The calendar month (no payday set), as the old month view drew it. */
const buildMonthCalendar = (year: number, month: number, expenses: Expense[], incomes: Income[], bills: RecurringBill[], today: string) =>
  buildCycleCalendar(getPaydayCycleRange(year, month, null), expenses, incomes, bills, [], today);

describe("buildMonthCalendar grid", () => {
  it("starts the grid on the Sunday of the week holding the 1st", () => {
    // 1 Feb 2026 is a Sunday: no padding before, 28 days = 4 weeks.
    const feb = buildMonthCalendar(2026, 2, [], [], [], "2026-02-01");
    expect(feb.cells).toHaveLength(28);
    expect(feb.cells[0]).toMatchObject({ date: "2026-02-01", inMonth: true });
  });
  it("pads a Wednesday start with the previous month's last days", () => {
    // 1 Apr 2026 is a Wednesday.
    const apr = buildMonthCalendar(2026, 4, [], [], [], "2026-04-01");
    expect(apr.cells[0]).toMatchObject({ date: "2026-03-29", inMonth: false });
    expect(apr.cells[3]).toMatchObject({ date: "2026-04-01", inMonth: true });
    expect(apr.cells).toHaveLength(35);
    expect(apr.cells.length % 7).toBe(0);
  });
  it("handles a leap-year February and 6-week months", () => {
    // 1 Feb 2024 is a Thursday, 29 days.
    const feb = buildMonthCalendar(2024, 2, [], [], [], "2024-02-01");
    expect(Object.keys(feb.byDate)).toHaveLength(29);
    expect(feb.byDate["2024-02-29"].inMonth).toBe(true);
    // 1 Nov 2025 is a Saturday: 6 weeks.
    expect(buildMonthCalendar(2025, 11, [], [], [], "2025-11-01").cells).toHaveLength(42);
  });
  it("marks today", () => {
    const march = buildMonthCalendar(2026, 3, [], [], [], "2026-03-10");
    expect(march.cells.filter(cell => cell.isToday).map(cell => cell.date)).toEqual(["2026-03-10"]);
  });
});

describe("buildMonthCalendar totals", () => {
  it("adds in satang so 19.99 + 0.01 is exactly 20", () => {
    const data = buildMonthCalendar(2026, 3, [expense({ id: "a", amount: 19.99 }), expense({ id: "b", amount: 0.01 })], [income({ amount: 0.1 }), income({ id: "j", amount: 0.2 })], [], "2026-03-01");
    expect(data.totalExpense).toBe(20);
    expect(data.byDate["2026-03-10"].expense).toBe(20);
    expect(data.totalIncome).toBe(0.3);
    expect(data.net).toBe(-19.7);
  });
  it("counts only rows of that month", () => {
    const data = buildMonthCalendar(2026, 3, [expense({ expenseDate: "2026-02-28" }), expense({ expenseDate: "2026-04-01" })], [income({ incomeDate: "2026-04-01" })], [], "2026-03-01");
    expect(data.totalExpense).toBe(0);
    expect(data.totalIncome).toBe(0);
    expect(data.expenseCount).toBe(0);
  });
  it("leaves out internal transfers and cancelled rows", () => {
    const transfer = { analysis: { kind: "transfer" } } as Partial<Expense>;
    const data = buildMonthCalendar(
      2026, 3,
      [expense({ id: "ok", amount: 50 }), expense({ id: "t", amount: 900, ...transfer }), expense({ id: "c", amount: 700, status: "cancelled" })],
      [income({ id: "ok", amount: 80 }), income({ id: "t", amount: 5000, ...(transfer as Partial<Income>) })],
      [], "2026-03-01"
    );
    expect(data.totalExpense).toBe(50);
    expect(data.totalIncome).toBe(80);
    expect(data.expenseCount).toBe(1);
    expect(data.incomeCount).toBe(1);
    expect(data.byDate["2026-03-10"].expenses.map(row => row.id)).toEqual(["ok"]);
  });
  it("lists pending expenses in the day but never adds them", () => {
    const data = buildMonthCalendar(2026, 3, [expense({ id: "p", amount: 300, status: "pending" })], [], [], "2026-03-01");
    expect(data.totalExpense).toBe(0);
    expect(data.byDate["2026-03-10"].expense).toBe(0);
    expect(data.byDate["2026-03-10"].expenses.map(row => row.id)).toEqual(["p"]);
  });
});

describe("buildMonthCalendar bills", () => {
  it("puts a monthly bill on its due day without touching totals", () => {
    const data = buildMonthCalendar(2026, 3, [], [], [bill({})], "2026-03-01");
    expect(data.byDate["2026-03-15"].billDues.map(due => due.bill.id)).toEqual(["b"]);
    expect(data.totalExpense).toBe(0);
  });
  it("skips inactive bills", () => {
    expect(buildMonthCalendar(2026, 3, [], [], [bill({ isActive: false })], "2026-03-01").byDate["2026-03-15"].billDues).toEqual([]);
  });
});

describe("availableCalendarYears", () => {
  it("returns the current year even without data", () => {
    expect(availableCalendarYears([], [], 2026)).toEqual([2026]);
  });
  it("merges years with data, newest first", () => {
    expect(availableCalendarYears([expense({ expenseDate: "2024-05-01" })], [income({ incomeDate: "2025-01-01" })], 2026)).toEqual([2026, 2025, 2024]);
  });
});

describe("formatCompactBaht", () => {
  it.each([[850, "850"], [12500, "12.5k"], [1000, "1k"], [0, "0"], [1200000, "1.2M"], [-2500, "-2.5k"]])("%s -> %s", (amount, text) => {
    expect(formatCompactBaht(amount)).toBe(text);
  });
});

describe("buildCycleCalendar payday cycle", () => {
  const cycle = getPaydayCycleRange(2026, 12, 25); // 25 Nov - 24 Dec 2026
  const build = (expenses: Expense[] = [], incomes: Income[] = [], bills: RecurringBill[] = [], dues: UnpaidInstallment[] = [], today = "2026-12-10", source: "all" | "statement" | "cash" = "all") =>
    buildCycleCalendar(cycle, expenses, incomes, bills, dues, today, source);

  it("runs from the 25th to the 24th, with padding days that carry nothing", () => {
    const data = build();
    expect(Object.keys(data.byDate)).toHaveLength(30);
    expect(data.byDate["2026-11-25"].inMonth).toBe(true);
    expect(data.byDate["2026-11-24"]).toBeUndefined();
    expect(data.cells.length % 7).toBe(0);
    expect(data.cells.filter(cell => !cell.inMonth).every(cell => cell.expense === 0 && cell.billDues.length === 0)).toBe(true);
  });

  it("counts rows across both months and none outside the cycle", () => {
    const data = build([expense({ id: "a", expenseDate: "2026-11-25", amount: 10 }), expense({ id: "b", expenseDate: "2026-12-24", amount: 20 }), expense({ id: "c", expenseDate: "2026-11-24", amount: 400 }), expense({ id: "d", expenseDate: "2026-12-25", amount: 800 })]);
    expect(data.totalExpense).toBe(30);
    expect(data.expenseCount).toBe(2);
  });

  it("labels the first day of the cycle and the 1st of the new month", () => {
    const labels = Object.values(build().byDate).filter(day => day.boundaryLabel).map(day => [day.date, day.boundaryLabel]);
    expect(labels).toEqual([["2026-11-25", "25 Nov"], ["2026-12-01", "1 Dec"]]);
  });

  it("sizes the spend bar against the biggest day", () => {
    const data = build([expense({ id: "a", expenseDate: "2026-12-02", amount: 100 }), expense({ id: "b", expenseDate: "2026-12-03", amount: 400 })]);
    expect(data.byDate["2026-12-03"].spendRatio).toBe(1);
    expect(data.byDate["2026-12-02"].spendRatio).toBe(0.25);
    expect(data.byDate["2026-12-04"].spendRatio).toBe(0);
  });

  it("counts no-spend days and the daily average only over days that have passed", () => {
    // 25 Nov - 10 Dec is 16 days; one of them has a 160 baht expense.
    const data = build([expense({ expenseDate: "2026-12-02", amount: 160 })], [], [], [], "2026-12-10");
    expect(data.noSpendDays).toBe(15);
    expect(data.avgDailyExpense).toBe(10);
  });

  it("filters by where the row came from", () => {
    const statementRow = expense({ id: "s", amount: 300, source: "import_scb", expenseDate: "2026-12-02" });
    const cashRow = expense({ id: "c", amount: 50, expenseDate: "2026-12-02" });
    expect(build([statementRow, cashRow], [], [], [], "2026-12-10", "statement").totalExpense).toBe(300);
    expect(build([statementRow, cashRow], [], [], [], "2026-12-10", "cash").totalExpense).toBe(50);
    expect(build([statementRow, cashRow]).totalExpense).toBe(350);
  });

  it("puts bills and installment terms on their due dates without touching totals", () => {
    const due: UnpaidInstallment = { planId: "p", name: "SPayLater", dueDate: "2026-12-05", amount: 1200 };
    const data = build([], [], [bill({ dueDay: 28 })], [due, { ...due, dueDate: "2027-01-05" }]);
    expect(data.byDate["2026-11-28"].billDues.map(item => item.bill.id)).toEqual(["b"]);
    expect(data.byDate["2026-12-05"].installmentDues.map(item => item.amount)).toEqual([1200]);
    expect(data.totalExpense).toBe(0);
  });

  it("shows no bill reminder for days before the bill was saved", () => {
    const data = buildMonthCalendar(2026, 3, [], [], [bill({ createdAt: "2026-03-20T05:00:00.000Z" })], "2026-03-01");
    expect(data.byDate["2026-03-15"].billDues).toEqual([]);
  });

  it("nets refunds against expenses instead of counting them as income", () => {
    const refund = income({
      id: "ref-1",
      amount: 200,
      incomeDate: "2026-12-02",
      analysis: { category: null, kind: "refund", accountId: null, accountName: null, transferId: null, refundExpenseId: "a", refundCategory: "อาหาร", balanceTreatment: "auto", balanceAnchor: null },
    });
    const data = build([expense({ id: "a", expenseDate: "2026-12-02", amount: 500 })], [income({ id: "sal", amount: 1000, incomeDate: "2026-11-25" }), refund]);
    expect(data.totalIncome).toBe(1000);
    expect(data.incomeCount).toBe(1);
    expect(data.totalExpense).toBe(300);
    expect(data.byDate["2026-12-02"].income).toBe(0);
    expect(data.byDate["2026-12-02"].expense).toBe(300);
    expect(data.byDate["2026-12-02"].incomes.map(r => r.id)).toEqual(["ref-1"]);
  });

  describe("salary paid early", () => {
    const salary = income({ id: "sal", amount: 45000, incomeDate: "2026-12-24" });
    const other = income({ id: "other", amount: 300, incomeDate: "2026-12-22", incomeType: "อื่น ๆ" });
    const buildWithPayday = (range: typeof cycle) => buildCycleCalendar(range, [], [salary, other], [], [], "2026-12-24", "all", [], 25);

    it("stays on the day it was paid but out of the closing cycle's total", () => {
      const data = buildWithPayday(cycle);
      expect(data.totalIncome).toBe(300);
      expect(data.incomeCount).toBe(1);
      expect(data.net).toBe(300);
      expect(data.byDate["2026-12-24"].income).toBe(45000);
      expect(data.byDate["2026-12-24"].incomes.map(row => row.id)).toEqual(["sal"]);
      expect(data.salaryForNextCycle.map(row => row.id)).toEqual(["sal"]);
      expect(data.salaryPaidBeforeCycle).toEqual([]);
    });

    it("counts in the cycle it pays for, where no day shows it", () => {
      const data = buildWithPayday(getPaydayCycleRange(2027, 1, 25));
      expect(data.totalIncome).toBe(45000);
      expect(data.incomeCount).toBe(1);
      expect(data.cells.every(cell => cell.income === 0)).toBe(true);
      expect(data.salaryPaidBeforeCycle.map(row => row.id)).toEqual(["sal"]);
      expect(data.salaryForNextCycle).toEqual([]);
    });

    it("follows the source filter", () => {
      const statementOnly = buildCycleCalendar(cycle, [], [salary], [], [], "2026-12-24", "statement", [], 25);
      expect(statementOnly.salaryForNextCycle).toEqual([]);
    });
  });

  it("includes credit card statement due rows on their due day without touching totals", () => {
    const data = buildCycleCalendar(cycle, [], [], [], [], "2026-12-10", "all", [
      { id: "card-1", name: "SCB Card", dueDate: "2026-12-15", amount: 4200, daysUntil: 5 },
    ]);
    expect(data.byDate["2026-12-15"].billDues).toHaveLength(1);
    expect(data.byDate["2026-12-15"].billDues[0]).toMatchObject({ amount: 4200, bill: { name: "SCB Card balance", cardAccountId: "card-1" } });
    expect(data.totalExpense).toBe(0);
  });
});
