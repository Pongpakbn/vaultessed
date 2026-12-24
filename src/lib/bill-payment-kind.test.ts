import { describe, expect, it } from "vitest";
import { defaultBillPaymentKind, findBillPaymentMatch } from "./bill-payment-kind";

const bill = { amount: 590, cardAccountId: null };
const due = "2026-12-15";
const expense = (amount: number, expenseDate: string) => ({ amount, expenseDate });

describe("the option the bill payment dialog opens on", () => {
  it("is a new expense when nothing recorded matches the bill", () => {
    expect(defaultBillPaymentKind(bill, due, [])).toBe("new");
    expect(defaultBillPaymentKind(bill, due, [expense(589.99, due), expense(590, "2026-12-23")])).toBe("new");
  });
  it("is the recorded expense when one matches, up to a week either side of the due date", () => {
    for (const date of ["2026-12-08", due, "2026-12-22"]) {
      expect(findBillPaymentMatch([expense(100, due), expense(590, date)], bill, due)).toEqual(expense(590, date));
      expect(defaultBillPaymentKind(bill, due, [expense(590, date)])).toBe("existing");
    }
  });
  it("stays on recorded expenses while they load or when loading failed, since a match may exist", () => {
    expect(defaultBillPaymentKind(bill, due, null)).toBe("existing");
  });
  it("stays on recorded transfers for a card bill, which the server never pays with a new expense", () => {
    expect(defaultBillPaymentKind({ ...bill, cardAccountId: "card" }, due, [])).toBe("existing");
  });
});
