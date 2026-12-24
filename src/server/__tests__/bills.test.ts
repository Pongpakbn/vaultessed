import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ALICE, BOB, caller, createTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let call: ReturnType<typeof caller>;
beforeAll(async () => { t = await createTestDb(); call = caller(t); }, 30000);
afterAll(async () => { await t.pg.close(); });
beforeEach(async () => { await t.reset(); await t.pg.exec("truncate installment_payments, installment_plans, bill_payments, recurring_bills cascade"); });

const bill = (over: Record<string, unknown> = {}) => ({ name: "Internet", amount: 599, frequency: "monthly", dueDay: 5, dueMonth: null, category: "บิล", isActive: true, ...over });
const expense = (over: Record<string, unknown> = {}) => ({ amount: 599, merchantName: "ISP", expenseDate: "2026-10-05", category: "บิล", paymentMethod: null, source: "web", status: "confirmed", note: null, ...over });
const addBill = async (over: Record<string, unknown> = {}, user = ALICE) => (await (await call(user, "POST", "/bills", bill(over))).json()).id as string;

describe("auth", () => {
  it.each([["GET", "/bills"], ["GET", "/installments"], ["POST", "/installments/plans"]])("%s %s without a session is 401", async (m, p) => {
    expect((await call(null, m, p, m === "POST" ? {} : undefined)).status).toBe(401);
  });
});

describe("bills", () => {
  it("creates, lists in due-day order, updates, toggles and deletes", async () => {
    await call(ALICE, "POST", "/bills", bill({ name: "Water", dueDay: 20 }));
    const created = await call(ALICE, "POST", "/bills", bill());
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ name: "Internet", amount: 599, frequency: "monthly", dueDay: 5, isActive: true, lastPaidDueDate: null });
    const list = await (await call(ALICE, "GET", "/bills")).json();
    expect(list.map((b: { name: string }) => b.name)).toEqual(["Internet", "Water"]);

    const id = list[0].id;
    expect(await (await call(ALICE, "PATCH", `/bills/${id}`, { isActive: false, amount: 650 })).json()).toMatchObject({ isActive: false, amount: 650, name: "Internet" });
    expect(await (await call(ALICE, "PATCH", `/bills/${id}`, {})).json()).toBeNull();
    expect((await call(ALICE, "DELETE", `/bills/${id}`)).status).toBe(204);
    expect((await call(ALICE, "DELETE", `/bills/${id}`)).status).toBe(404);
  });
  it("keeps bills private to their owner", async () => {
    const id = await addBill();
    expect(await (await call(BOB, "GET", "/bills")).json()).toEqual([]);
    expect((await call(BOB, "PATCH", `/bills/${id}`, { amount: 1 })).status).toBe(404);
    expect((await call(BOB, "DELETE", `/bills/${id}`)).status).toBe(404);
  });
  it("checks the schedule against the frequency", async () => {
    for (const [over, message] of [[{ frequency: "weekly", dueDay: 8 }, "1 (Monday)"], [{ dueDay: 32 }, "1 to 31"], [{ frequency: "yearly", dueMonth: null }, "1 to 12"], [{ name: " " }, "name is required"], [{ amount: 1.005 }, "2 decimal"], [{ amount: 20_000_000 }, "10,000,000"]] as const) {
      const res = await call(ALICE, "POST", "/bills", bill(over));
      expect(res.status).toBe(400);
      expect(JSON.stringify(await res.json())).toContain(message);
    }
    expect((await call(ALICE, "POST", "/bills", bill({ frequency: "yearly", dueMonth: 3, dueDay: 31 }))).status).toBe(201);
    expect((await call(ALICE, "POST", "/bills", bill({ name: "Gym", frequency: "weekly", dueDay: 7, dueMonth: 5 }))).status).toBe(201);
    const stored = (await (await call(ALICE, "GET", "/bills")).json()).find((b: { name: string }) => b.name === "Gym");
    expect(stored.dueMonth).toBeNull(); // a month only means something for yearly bills
  });
});

describe("payments", () => {
  it("records a new payment as an expense and marks the occurrence paid, once", async () => {
    const id = await addBill();
    const paid = await call(ALICE, "POST", `/bills/${id}/payments`, { kind: "new", dueDate: "2026-10-05", amount: 599, paidOn: "2026-10-04" });
    expect(paid.status).toBe(201);
    expect(await paid.json()).toMatchObject({ amount: 599, expenseDate: "2026-10-04", status: "confirmed" });
    expect((await (await call(ALICE, "GET", "/bills")).json())[0].lastPaidDueDate).toBe("2026-10-05");

    const again = await call(ALICE, "POST", `/bills/${id}/payments`, { kind: "new", dueDate: "2026-10-05", amount: 599, paidOn: "2026-10-04" });
    expect(again.status).toBe(400);
    expect((await again.json()).error.message).toMatch(/already_paid/);

    const history = await (await call(ALICE, "GET", `/bills/${id}/payments`)).json();
    expect(history).toMatchObject([{ paidOn: "2026-10-04", dueDate: "2026-10-05", amount: 599 }]);
  });
  it("tags the new payment with an account in the same transaction", async () => {
    const id = await addBill();
    await call(ALICE, "POST", "/accounts", { name: "SCB", kind: "bank", institution: "SCB", numberLast4: "1234", statementDay: null, dueDay: null });
    const acc = (await (await call(ALICE, "GET", "/accounts")).json())[0].id;
    const paid = await (await call(ALICE, "POST", `/bills/${id}/payments`, { kind: "new", dueDate: "2026-10-05", amount: 599, paidOn: "2026-10-04", accountId: acc })).json();
    const listed = (await (await call(ALICE, "GET", "/expenses")).json()).find((e: { id: string }) => e.id === paid.id);
    expect(listed.analysis.accountId).toBe(acc);
  });
  it("links an existing expense, and refuses to reuse it", async () => {
    const id = await addBill(), other = await addBill({ name: "Phone" });
    const e = await (await call(ALICE, "POST", "/expenses", expense())).json();
    expect((await call(ALICE, "POST", `/bills/${id}/payments`, { kind: "existing", dueDate: "2026-10-05", expenseId: e.id })).status).toBe(201);
    const reuse = await call(ALICE, "POST", `/bills/${other}/payments`, { kind: "existing", dueDate: "2026-10-05", expenseId: e.id });
    expect(reuse.status).toBeGreaterThanOrEqual(400);
    expect((await call(BOB, "POST", `/bills/${id}/payments`, { kind: "new", dueDate: "2026-11-05", amount: 1, paidOn: "2026-11-01" })).status).toBe(400);
  });
  it("lists candidate expenses around the due date that are not already used", async () => {
    const id = await addBill();
    const near = await (await call(ALICE, "POST", "/expenses", expense({ expenseDate: "2026-10-03" }))).json();
    const used = await (await call(ALICE, "POST", "/expenses", expense({ expenseDate: "2026-10-04" }))).json();
    await call(ALICE, "POST", "/expenses", expense({ expenseDate: "2026-06-01" })); // too far from the due date
    await call(ALICE, "POST", `/bills/${id}/payments`, { kind: "existing", dueDate: "2026-09-05", expenseId: used.id });
    const list = await (await call(ALICE, "GET", `/bills/${id}/payment-candidates?dueDate=2026-10-05`)).json();
    expect(list.map((e: { id: string }) => e.id)).toEqual([near.id]);
  });
});

describe("installments", () => {
  const terms = [{ dueDate: "2026-10-10", amount: 1000 }, { dueDate: "2026-11-10", amount: 1000 }, { dueDate: "2026-12-10", amount: 1000 }];
  const plan = (over: Record<string, unknown> = {}) => ({ id: null, name: "Phone", terms, isActive: true, accountId: null, ...over });
  const state = async (user = ALICE) => (await call(user, "GET", "/installments")).json();

  it("saves a plan, edits it by id and isolates it per user", async () => {
    expect((await call(ALICE, "POST", "/installments/plans", plan())).status).toBe(204);
    const s = await state();
    expect(s.plans).toMatchObject([{ name: "Phone", isActive: true, terms }]);
    expect(await state(BOB)).toEqual({ plans: [], payments: [] });
    await call(ALICE, "POST", "/installments/plans", plan({ id: s.plans[0].id, name: "Phone 2", isActive: false }));
    expect((await state()).plans).toMatchObject([{ name: "Phone 2", isActive: false }]);
  });
  it("rejects a bad plan: empty name, long name, no terms", async () => {
    for (const over of [{ name: " " }, { name: "x".repeat(101) }, { terms: [] }]) expect((await call(ALICE, "POST", "/installments/plans", plan(over))).status).toBe(400);
  });
  it("refuses a duplicate plan name", async () => {
    await call(ALICE, "POST", "/installments/plans", plan());
    const dup = await call(ALICE, "POST", "/installments/plans", plan());
    expect(dup.status).toBe(409);
  });
  it("links an expense to a term, then unlinks it", async () => {
    await call(ALICE, "POST", "/installments/plans", plan());
    const planId = (await state()).plans[0].id;
    const e = await (await call(ALICE, "POST", "/expenses", expense({ amount: 1000, expenseDate: "2026-10-10" }))).json();
    expect((await call(ALICE, "POST", "/installments/payments", { planId, dueDate: "2026-10-10", expenseId: e.id })).status).toBe(204);
    const linked = (await state()).payments;
    expect(linked).toMatchObject([{ planId, dueDate: "2026-10-10", expenseId: e.id }]);
    expect((await call(ALICE, "POST", "/installments/payments", { planId, dueDate: "2026-11-10", expenseId: e.id })).status).toBeGreaterThanOrEqual(400);
    expect((await call(ALICE, "DELETE", `/installments/payments/${linked[0].id}`)).status).toBe(204);
    expect((await state()).payments).toEqual([]);
  });
  it("reconciles a payment whose amount differs, only with the right expected amount, and unlinking restores the plan", async () => {
    await call(ALICE, "POST", "/installments/plans", plan());
    const planId = (await state()).plans[0].id;
    const e = await (await call(ALICE, "POST", "/expenses", expense({ amount: 1010, expenseDate: "2026-10-10" }))).json();
    const wrong = await call(ALICE, "POST", "/installments/payments/reconcile", { planId, dueDate: "2026-10-10", expenseId: e.id, expectedAmount: 900, actualAmount: 1010 });
    expect(wrong.status).toBe(400);
    expect((await call(ALICE, "POST", "/installments/payments/reconcile", { planId, dueDate: "2026-10-10", expenseId: e.id, expectedAmount: 1000, actualAmount: 1010 })).status).toBe(204);
    expect((await state()).plans[0].terms[0].amount).toBe(1010);
    expect((await call(ALICE, "DELETE", `/installments/payments/${(await state()).payments[0].id}`)).status).toBe(204);
    expect((await state()).plans[0].terms).toEqual(terms);
  });
});
