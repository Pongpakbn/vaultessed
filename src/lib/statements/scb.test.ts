import { describe, expect, it } from "vitest";
import { findAccountLast4, parseScbStatement, type StatementPage, type StatementText } from "./scb";

const item = (text: string, x: number, y: number, width = 50): StatementText => ({ text, x, y, width });
const header = [item("SCB Statement September 2026", 10, 800), item("Withdrawal", 260, 750, 60), item("Deposit", 360, 750, 60), item("Balance", 460, 750, 60)];
const row = (date: string, description: string, amount: string, direction: "income" | "expense", balance: string, y: number) => [item(date, 10, y), item(description, 90, y, 140), item(amount, direction === "expense" ? 280 : 380, y, 40), item(balance, 480, y, 40)];

describe("SCB statement text tables", () => {
  it("only uses a time directly following the transaction date for reconciliation", () => {
    const result = parseScbStatement([{ number: 1, items: [...header,
      ...row("01/09/2026", "09:30:00 Purchase", "100.00", "expense", "900.00", 700),
      ...row("02/09/2026", "Store open 10:00", "100.00", "expense", "800.00", 680),
    ] }]);
    expect(result.rows[0].occurredAt).toBe("2026-09-01T02:30:00.000Z");
    expect(result.rows[1].occurredAt).toBeUndefined();
  });

  it("keeps the leading time out of the description so category rules can match the merchant", () => {
    const result = parseScbStatement([{ number: 1, items: [...header,
      ...row("01/09/2026", "09:30:00 Purchase", "100.00", "expense", "900.00", 700),
      ...row("02/09/2026", "Store open 10:00", "100.00", "expense", "800.00", 680),
    ] }]);
    expect(result.rows[0].description).toBe("Purchase");
    // a time inside the merchant text is part of the name and stays
    expect(result.rows[1].description).toBe("Store open 10:00");
  });
  it("joins a wrapped merchant name to the row above, but not a footer at the date column", () => {
    const result = parseScbStatement([{ number: 1, items: [...header,
      ...row("01/09/2026", "Transfer to", "100.00", "expense", "900.00", 700),
      item("Somchai Jaidee", 90, 688, 140),
      ...row("02/09/2026", "Coffee", "50.00", "expense", "850.00", 670),
      item("Page 1 of 2", 10, 100, 60),
    ] }]);
    expect(result.rows.map(r => r.description)).toEqual(["Transfer to Somchai Jaidee", "Coffee"]);
    expect(result.rows[0].rawText).toContain("Somchai Jaidee");
    expect(result.validation.canImport).toBe(true);
  });

  it("keeps the page footer out of the last row's description even when it sits in the description column", () => {
    const result = parseScbStatement([{ number: 1, items: [...header,
      ...row("01/09/2026", "X2 ENET DESC : จ่ายบิล Kaprao Club NOTE : -", "100.00", "expense", "900.00", 700),
      item("เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ จึงไม่ต้องมีการลงลายมือ", 90, 120, 300),
    ] }]);
    expect(result.rows[0].description).toBe("X2 ENET DESC : จ่ายบิล Kaprao Club NOTE : -");
    expect(result.rows[0].rawText).not.toContain("ออกโดยระบบ");
  });

  it("reconciles every balance and the independent opening/closing totals in cents", () => {
    const result = parseScbStatement([{ number: 1, items: [...header,
      item("Opening balance 1,000.00", 10, 730),
      ...row("01/09/2026", "Purchase", "100.10", "expense", "899.90", 700),
      ...row("02/09/2026", "Income", "50.20", "income", "950.10", 680),
      item("Total withdrawals 100.10", 10, 640), item("Total deposits 50.20", 10, 620),
      item("Closing balance 950.10", 10, 600),
    ] }]);
    expect(result.validation).toMatchObject({ status: "matched", detectedRows: 2, unreadRows: 0, checkedBalances: 2, incomeTotal: 50.2, expenseTotal: 100.1, expectedClosingBalance: 950.1, closingBalance: 950.1, canImport: true });
    expect(result.rows[0].rawText).toContain("100.10");
    expect(result.rows[0].rawText).toContain("899.90");
  });

  it("does not call a report fully reconciled without an independent closing balance", () => {
    const result = parseScbStatement([{ number: 1, items: [...header, item("Opening balance 1,000.00", 10, 730), ...row("01/09/2026", "Purchase", "100.00", "expense", "900.00", 700)] }]);
    expect(result.validation.status).toBe("partial");
    expect(result.validation.closingBalance).toBeNull();
  });

  it.each(["Closing balance 899.00", "Total withdrawals 101.00", "Total deposits 10.00"])("blocks import when a declared total differs: %s", summary => {
    const result = parseScbStatement([{ number: 1, items: [...header, item("Opening balance 1,000.00", 10, 730), ...row("01/09/2026", "Purchase", "100.00", "expense", "900.00", 700), item(summary, 10, 600)] }]);
    expect(result.validation.status).toBe("mismatch");
    expect(result.validation.canImport).toBe(false);
  });

  it("counts unread dated rows and does not bridge a missing row with a guessed balance", () => {
    const result = parseScbStatement([{ number: 1, items: [...header, item("Opening balance 1,000.00", 10, 730),
      item("01/09/2026 Unreadable amount", 10, 700),
      ...row("02/09/2026", "Known", "50.00", "income", "850.00", 680),
    ] }]);
    expect(result.validation).toMatchObject({ detectedRows: 2, unreadRows: 1, checkedBalances: 0, mismatchedBalances: 0, canImport: false });
    expect(result.validation.expectedClosingBalance).toBeNull();
  });

  it("blocks out-of-order rows instead of claiming successful reconciliation", () => {
    const result = parseScbStatement([{ number: 1, items: [...header, ...row("02/09/2026", "Later", "100.00", "expense", "900.00", 700), ...row("01/09/2026", "Earlier", "50.00", "income", "950.00", 680)] }]);
    expect(result.validation).toMatchObject({ outOfOrder: true, canImport: false, status: "mismatch" });
  });
  it("uses debit/credit columns and preserves identical transactions as separate rows", () => {
    const result = parseScbStatement([{ number: 1, items: [...header,
      item("Balance brought forward", 10, 730, 150), item("1,000.00", 480, 730, 40),
      ...row("01/09/26", "Transfer", "100.00", "expense", "900.00", 700),
      ...row("01/09/26", "Transfer", "100.00", "expense", "800.00", 680),
      ...row("02/09/26", "Received", "50.00", "income", "850.00", 660),
    ] }]);
    expect(result.rows.map(r => [r.date, r.amount, r.direction])).toEqual([
      ["2026-09-01", 100, "expense"], ["2026-09-01", 100, "expense"], ["2026-09-02", 50, "income"],
    ]);
    expect(new Set(result.rows.map(r => r.key)).size).toBe(3);
    expect(result.warnings).toEqual([]);
  });

  it("carries balances across pages but flags inconsistent direction for manual review", () => {
    const pages: StatementPage[] = [
      { number: 1, items: [...header, ...row("01/09/2026", "First", "100.00", "expense", "900.00", 700)] },
      { number: 2, items: [...header, ...row("02/09/2026", "Second", "50.00", "income", "920.00", 700)] },
    ];
    const result = parseScbStatement(pages);
    expect(result.rows[1].direction).toBe("unknown");
    expect(result.validation.status).toBe("mismatch");
    expect(result.validation.canImport).toBe(false);
  });

  it("accepts Buddhist dates and derives direction only from signed money or matching balance changes", () => {
    const result = parseScbStatement([{ number: 1, items: [item("SCB Statement 2569", 10, 800),
      item("01/09/69 Transfer 100.00 900.00", 10, 700, 500),
      item("02/09/2569 Received 50.00 950.00", 10, 680, 500),
      item("03/09/2569 Payment -25.00", 10, 660, 500),
    ] }]);
    expect(result.rows.map(r => r.direction)).toEqual(["unknown", "income", "expense"]);
    expect(result.rows[0].date).toBe("2026-09-01");
  });

  it("does not guess a two-digit year without document context, or silently discard invalid dates", () => {
    const result = parseScbStatement([{ number: 1, items: [item("SCB", 10, 800), item("01/09/69 Transfer 100.00", 10, 700), item("31/02/69 Transfer 50.00", 10, 680)] }]);
    expect(result.rows).toHaveLength(0);
    expect(result.warnings.join(" ")).toContain("2 rows");
    expect(result.text).toContain("31/02/69");
  });

  it("refuses other banks and never treats opening balances as income", () => {
    expect(() => parseScbStatement([{ number: 1, items: [item("Other bank 2026", 10, 800)] }])).toThrow("SCB");
    const result = parseScbStatement([{ number: 1, items: [...header, item("01/09/2026 Opening balance 1,000.00", 10, 700)] }]);
    expect(result.rows).toHaveLength(0);
  });
});

describe("findAccountLast4", () => {
  it.each([
    ["เลขที่บัญชี 123-4-56789-0", "7890"],
    ["Account No. XXX-X-X5678-9", "6789"],
    ["Account Number: 1234567890", "7890"],
    ["เลขที่บัญชี: xxx-x-xx345-6", "3456"],
  ])("reads %s", (text, last4) => expect(findAccountLast4(`SCB Statement
${text}
Balance`)).toBe(last4));
  it.each(["SCB Statement September 2026", "Account No. XXX-X-XXXX1-X", "Balance 1,234,567.00"])("returns null for %s", text => expect(findAccountLast4(text)).toBeNull());
});
