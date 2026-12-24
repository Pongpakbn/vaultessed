import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TransactionDetails } from "./transaction-details";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { IncomeTable } from "@/components/incomes/income-table";
import { demoSeed } from "@/lib/mock-data";

const { expenses: mockExpenses, incomes: mockIncomes } = demoSeed();
import { storedLabel } from "@/lib/stored-labels";
import type { Expense, Income } from "@/types/finance";

const actions = { onEdit: () => {}, onAnalyze: () => {}, onDelete: () => {} };
const render = (row: Expense | Income) => renderToStaticMarkup(createElement(TransactionDetails, { row, actions }));

describe("transaction details and ledger actions", () => {
  it("shows the full note, payment method, source and status without inventing an occurrence time", () => {
    const row = { ...mockExpenses[0], occurredAt: null, note: "หมายเหตุฉบับเต็ม\nบรรทัดที่สอง", createdAt: "2026-09-01T12:34:00Z" };
    const html = render(row);
    expect(html).toContain(row.note);
    expect(html).toContain(storedLabel(row.paymentMethod!));
    expect(html).toContain("No time given");
    expect(html).not.toContain("19:34");
    expect(html).toContain("Edit entry");
  });
  it("shows a known occurrence time in Bangkok time", () => {
    expect(render({ ...mockExpenses[0], occurredAt: "2026-09-01T12:34:00Z" })).toContain("19:34");
  });
  it("keeps imported original records read-only while allowing analysis and delete confirmation", () => {
    const html = render({ ...mockExpenses[0], source: "import_scb", statementOrigin: { version: 1, bank: "SCB", date: "2026-09-01", description: "ต้นฉบับจากธนาคาร", amount: 125, direction: "expense", page: 2, raw_text: "original bank row" } });
    expect(html).not.toContain(">Edit entry<");
    // The origin details sit in a collapsed disclosure and render only when opened, so check its summary.
    expect(html).toContain("Original data from the SCB statement");
    expect(html).toContain("Category / transfer / refund");
    expect(html).toContain("Delete entry…");
  });
  it("also protects legacy imported income", () => {
    const html = render({ ...mockIncomes[0], id: "00000000-0000-5000-8000-000000000000", source: "web", note: "SCB Statement · legacy" });
    expect(html).not.toContain(">Edit entry<");
    expect(html).toContain("Original data from the SCB statement");
  });
  it("shows the income note and positive amount", () => {
    const html = render({ ...mockIncomes[0], note: "รายรับฉบับเต็ม" });
    expect(html).toContain("รายรับฉบับเต็ม");
    expect(html).toContain("Money in");
    expect(html).toContain("plus ");
    expect(html).not.toContain("Payment method");
  });
  it.each(["pending", "cancelled"] as const)("preserves the %s expense status in the details", status => {
    expect(render({ ...mockExpenses[0], status })).toContain(status === "pending" ? "Pending" : "Cancelled");
  });
  it("shows analysis category and original category separately", () => {
    const html = render({ ...mockExpenses[0], category: "อื่น ๆ", analysis: { category: "อาหาร", kind: "transfer", accountId: "a", accountName: "บัญชีทดสอบ", transferId: "t", refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null } });
    expect(html).toContain("Original category");
    expect(html).toContain("Food");
    expect(html).toContain("Transfer between own accounts");
    expect(html).toContain("บัญชีทดสอบ");
  });
  it("keeps only the detail entry point in expense and income rows", () => {
    const tables = [renderToStaticMarkup(createElement(ExpenseTable, { expenses: [mockExpenses[0]], onView: () => {}, sort: { column: "date", direction: "desc" }, onSort: () => {} })), renderToStaticMarkup(createElement(IncomeTable, { incomes: [mockIncomes[0]], incomeDay: null, onView: () => {}, sort: { column: "date", direction: "desc" }, onSort: () => {} }))];
    for (const html of tables) {
      expect(html).toContain("View ");
      expect(html).not.toContain("Edit entry");
      expect(html).not.toContain("Delete entry");
      expect(html).not.toContain("Manage entry");
    }
  });
});
