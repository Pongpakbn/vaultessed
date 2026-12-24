import { describe, expect, it } from "vitest";
import { defaultBillPaymentKind, findBillPaymentMatch } from "./bill-payment-kind";

const bill = { amount: 590, cardAccountId: null };
const due = "2026-12-15";
const expense = (amount: number, expenseDate: string) => ({ amount, expenseDate });

describe("the option the bill payment dialog opens on", () => {
  it("is a new expense when nothing recorded has the bill's amount", () => {
    expect(defaultBillPaymentKind(bill, [])).toBe("new");
    expect(defaultBillPaymentKind(bill, [expense(589.99, due)])).toBe("new");
  });
  it("stays on recorded expenses, with none picked, when the amount was paid over a week from the due date", () => {
    for (const [dueDate, paidOn] of [[due, "2026-12-23"], ["2026-12-05", "2026-12-14"]]) {
      const recorded = [expense(589.99, dueDate), expense(590, paidOn)];
      expect(findBillPaymentMatch(recorded, bill, dueDate)).toBeUndefined();
      expect(defaultBillPaymentKind(bill, recorded)).toBe("existing");
    }
  });
  it("is the recorded expense when one matches, up to a week either side of the due date", () => {
    for (const date of ["2026-12-08", due, "2026-12-22"]) {
      expect(findBillPaymentMatch([expense(100, due), expense(590, date)], bill, due)).toEqual(expense(590, date));
      expect(defaultBillPaymentKind(bill, [expense(590, date)])).toBe("existing");
    }
  });
  it("stays on recorded expenses while they load or when loading failed, since a match may exist", () => {
    expect(defaultBillPaymentKind(bill, null)).toBe("existing");
  });
  it("stays on recorded transfers for a card bill, which the server never pays with a new expense", () => {
    expect(defaultBillPaymentKind({ ...bill, cardAccountId: "card" }, [])).toBe("existing");
  });
});
