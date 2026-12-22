import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ALICE, BOB, caller, createTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let call: ReturnType<typeof caller>;
beforeAll(async () => { t = await createTestDb(); call = caller(t); }, 30000);
afterAll(async () => { await t.pg.close(); });
beforeEach(async () => { await t.reset(); await t.pg.exec("truncate category_rules, transfer_match_dismissals cascade"); });

const details = (over: Record<string, unknown> = {}) => ({ name: "SCB", kind: "bank", institution: "SCB", numberLast4: "1234", statementDay: null, dueDay: null, ...over });
const accounts = async (user = ALICE) => (await call(user, "GET", "/accounts")).json();
const addAccount = async (name: string, user = ALICE) => { await call(user, "POST", "/accounts", details({ name })); return (await accounts(user)).find((a: { name: string }) => a.name === name).id as string; };
const expense = (over: Record<string, unknown> = {}) => ({ amount: 500, merchantName: "x", expenseDate: "2026-10-02", category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, ...over });
const income = (over: Record<string, unknown> = {}) => ({ amount: 500, incomeDate: "2026-10-02", incomeType: "อื่น ๆ", note: null, ...over });

describe("auth", () => {
  it.each([["GET", "/accounts"], ["GET", "/transfers"], ["GET", "/category-rules"], ["POST", "/refunds"]])("%s %s without a session is 401", async (method, path) => {
    expect((await call(null, method, path, method === "POST" ? {} : undefined)).status).toBe(401);
  });
});

describe("accounts", () => {
  it("adds, edits, lists and isolates accounts", async () => {
    expect((await call(ALICE, "POST", "/accounts", details())).status).toBe(201);
    const [mine] = await accounts();
    expect(mine).toMatchObject({ name: "SCB", kind: "bank", institution: "SCB", numberLast4: "1234" });
    expect(await accounts(BOB)).toEqual([]);

    expect((await call(ALICE, "PATCH", `/accounts/${mine.id}`, details({ name: "SCB Savings" }))).status).toBe(204);
    expect((await accounts())[0].name).toBe("SCB Savings");
    expect((await call(BOB, "PATCH", `/accounts/${mine.id}`, details({ name: "x" }))).status).toBe(404);
  });
  it("keeps credit-card cycle days only for credit cards", async () => {
    await call(ALICE, "POST", "/accounts", details({ name: "Card", kind: "credit_card", statementDay: 25, dueDay: 10 }));
    await call(ALICE, "POST", "/accounts", details({ name: "Bank", kind: "bank", statementDay: 25, dueDay: 10 }));
    const list = await accounts();
    expect(list.find((a: { name: string }) => a.name === "Card")).toMatchObject({ statementDay: 25, dueDay: 10 });
    expect(list.find((a: { name: string }) => a.name === "Bank")).toMatchObject({ statementDay: null, dueDay: null });
  });
  it("rejects bad details with the form's messages and a duplicate name with 409", async () => {
    for (const [over, message] of [[{ name: " " }, "account name"], [{ numberLast4: "12" }, "4 digits"], [{ kind: "credit_card", statementDay: 40 }, "1 to 31"], [{ institution: "x".repeat(41) }, "40 characters"]] as const) {
      const res = await call(ALICE, "POST", "/accounts", details(over));
      expect(res.status).toBe(400);
      expect(JSON.stringify(await res.json())).toContain(message);
    }
    await call(ALICE, "POST", "/accounts", details());
    const dup = await call(ALICE, "POST", "/accounts", details());
    expect(dup.status).toBe(409);
    expect((await dup.json()).error.pgCode).toBe("23505");
  });
  it("sets and clears an opening balance", async () => {
    const id = await addAccount("Cash");
    expect((await call(ALICE, "PUT", `/accounts/${id}/opening-balance`, { balance: 1500.5, date: "2026-10-01" })).status).toBe(204);
    expect(await accounts()).toMatchObject([{ openingBalance: 1500.5, openingBalanceDate: "2026-10-01" }]);
    expect((await call(ALICE, "PUT", `/accounts/${id}/opening-balance`, { balance: 5, date: null })).status).toBe(400);
    expect((await call(ALICE, "PUT", `/accounts/${id}/opening-balance`, { balance: 20_000_000, date: "2026-10-01" })).status).toBe(400);
    await call(ALICE, "PUT", `/accounts/${id}/opening-balance`, { balance: null, date: null });
    expect((await accounts())[0].openingBalance).toBeNull();
  });
  it("makes one account the default, deletes an unused one and hides one with history", async () => {
    const a = await addAccount("A"), b = await addAccount("B");
    expect((await call(ALICE, "POST", `/accounts/${b}/default`)).status).toBe(204);
    expect((await accounts()).filter((x: { isDefault: boolean }) => x.isDefault).map((x: { id: string }) => x.id)).toEqual([b]);
    await call(ALICE, "POST", "/expenses", expense({ accountId: a }));
    expect(await (await call(ALICE, "DELETE", `/accounts/${a}`)).json()).toEqual({ result: "archived" });
    expect((await accounts()).find((x: { id: string }) => x.id === a).archivedAt).not.toBeNull();
    expect((await call(ALICE, "POST", `/accounts/${a}/restore`)).status).toBe(204);
    expect((await accounts()).find((x: { id: string }) => x.id === a).archivedAt).toBeNull();
    expect(await (await call(ALICE, "DELETE", `/accounts/${b}`)).json()).toEqual({ result: "deleted" });
  });
  it("answers account_not_found for another user's account", async () => {
    const bobs = await addAccount("Bob", BOB);
    const res = await call(ALICE, "POST", `/accounts/${bobs}/default`);
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/account_not_found/);
  });
});

describe("analysis and bulk edits", () => {
  it("sets an entry's account and category, and shows it on the list", async () => {
    const acc = await addAccount("SCB");
    await t.pg.exec(`insert into financial_settings(user_id, balance_as_of, current_balance) values ('${ALICE}', now(), 1000)`); // a balance treatment needs a configured balance
    const e = await (await call(ALICE, "POST", "/expenses", expense())).json();
    expect((await call(ALICE, "PUT", `/transactions/expense/${e.id}/analysis`, { category: "เดินทาง", accountId: acc, balanceTreatment: "included" })).status).toBe(204);
    const [listed] = await (await call(ALICE, "GET", "/expenses")).json();
    expect(listed.analysis).toMatchObject({ category: "เดินทาง", accountId: acc, balanceTreatment: "included" });
  });
  it("sets the account of many entries at once, all or nothing", async () => {
    const acc = await addAccount("SCB");
    const ids = [(await (await call(ALICE, "POST", "/expenses", expense())).json()).id, (await (await call(ALICE, "POST", "/expenses", expense({ amount: 7 }))).json()).id];
    expect(await (await call(ALICE, "POST", "/transactions/expense/bulk-account", { ids, accountId: acc })).json()).toEqual({ count: 2 });
    expect((await call(ALICE, "POST", "/transactions/expense/bulk-account", { ids: [], accountId: acc })).status).toBe(400);
  });
  it("categorises many entries and remembers the rule, which can be forgotten", async () => {
    const ids = [(await (await call(ALICE, "POST", "/expenses", expense({ merchantName: "7-Eleven" }))).json()).id];
    expect(await (await call(ALICE, "POST", "/transactions/expense/bulk-category", { ids, category: "ช้อปปิ้ง", remember: true })).json()).toEqual({ count: 1 });
    const rules = await (await call(ALICE, "GET", "/category-rules")).json();
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ direction: "expense", category: "ช้อปปิ้ง" });
    expect((await call(ALICE, "DELETE", `/category-rules/${rules[0].id}`)).status).toBe(204);
    expect(await (await call(ALICE, "GET", "/category-rules")).json()).toEqual([]);
  });
});

describe("category rules key on the merchant, not the bank's whole string", () => {
  it("stores the merchant part so a different note or prefix still matches", async () => {
    const ids = [(await (await call(ALICE, "POST", "/expenses", expense({ merchantName: "X2 ENET DESC : จ่ายบิล Kaprao Club NOTE : -" }))).json()).id];
    await call(ALICE, "POST", "/transactions/expense/bulk-category", { ids, category: "อาหาร", remember: true });
    const rules = await (await call(ALICE, "GET", "/category-rules")).json();
    expect(rules).toHaveLength(1);
    expect(rules[0].match_text).toBe("kaprao club");
  });
});

describe("transfers", () => {
  it("records a transfer between two accounts and removes it", async () => {
    const a = await addAccount("A"), b = await addAccount("B");
    expect((await call(ALICE, "POST", "/transfers", { from: a, to: b, amount: 1000, date: "2026-10-03" })).status).toBe(201);
    const list = await (await call(ALICE, "GET", "/transfers")).json();
    expect(list).toMatchObject([{ fromAccountId: a, toAccountId: b, amount: 1000, date: "2026-10-03" }]);
    expect((await call(BOB, "DELETE", `/transfers/${list[0].id}`)).status).toBe(400);
    expect((await call(ALICE, "DELETE", `/transfers/${list[0].id}`)).status).toBe(204);
    expect(await (await call(ALICE, "GET", "/transfers")).json()).toEqual([]);
  });
  it("refuses the same account on both sides", async () => {
    const a = await addAccount("A");
    const res = await call(ALICE, "POST", "/transfers", { from: a, to: a, amount: 5, date: "2026-10-03" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/invalid_accounts/);
  });
  it("links matching entries as a transfer in one batch, and links none when one pair is wrong", async () => {
    const a = await addAccount("A"), b = await addAccount("B");
    const out = (await (await call(ALICE, "POST", "/expenses", expense({ amount: 300 }))).json()).id;
    const into = (await (await call(ALICE, "POST", "/incomes", income({ amount: 300 }))).json()).id;
    const pair = { from: a, to: b, amount: 300, date: "2026-10-02", expenseId: out, incomeId: into };
    const bad = await call(ALICE, "POST", "/transfers/pairs", { pairs: [pair, { ...pair, amount: 999 }] });
    expect(bad.status).toBe(400);
    expect(await (await call(ALICE, "GET", "/transfers")).json()).toEqual([]);
    expect(await (await call(ALICE, "POST", "/transfers/pairs", { pairs: [pair] })).json()).toEqual({ count: 1 });
    expect(await (await call(ALICE, "GET", "/transfers")).json()).toHaveLength(1);
  });
  it("remembers rejected suggestions and forgets them on request", async () => {
    const e = (await (await call(ALICE, "POST", "/expenses", expense())).json()).id;
    expect((await call(ALICE, "POST", "/transfers/dismissals", { expenseId: e, incomeId: null })).status).toBe(204);
    expect(await (await call(ALICE, "GET", "/transfers/match-data")).json()).toEqual({ paidExpenseIds: [], dismissals: [{ expenseId: e, incomeId: null }], dismissalsAvailable: true });
    expect(await (await call(ALICE, "DELETE", "/transfers/dismissals")).json()).toEqual({ count: 1 });
  });
});

describe("refunds", () => {
  it("links an income as a refund of an expense and unlinks it", async () => {
    const e = (await (await call(ALICE, "POST", "/expenses", expense({ amount: 400 }))).json()).id;
    const i = (await (await call(ALICE, "POST", "/incomes", income({ amount: 100 }))).json()).id;
    expect((await call(ALICE, "POST", "/refunds", { expenseId: e, incomeId: i })).status).toBe(201);
    expect((await (await call(ALICE, "GET", "/incomes")).json())[0].analysis).toMatchObject({ kind: "refund", refundExpenseId: e });
    expect((await call(ALICE, "DELETE", `/refunds/${i}`)).status).toBe(204);
    expect((await (await call(ALICE, "GET", "/incomes")).json())[0].analysis?.kind ?? "normal").toBe("normal");
  });
  it("refuses a refund bigger than the expense", async () => {
    const e = (await (await call(ALICE, "POST", "/expenses", expense({ amount: 100 }))).json()).id;
    const res = await call(ALICE, "POST", "/refunds", { expenseId: e, amount: 500, date: "2026-10-03" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/refund_exceeds_expense|invalid_refund/);
  });
});

describe("hiding the main account", () => {
  it("promotes another account so there is still a main one", async () => {
    const a = await addAccount("A"), b = await addAccount("B");
    await call(ALICE, "POST", `/accounts/${a}/default`);
    await call(ALICE, "POST", "/expenses", expense({ accountId: a }));
    expect(await (await call(ALICE, "DELETE", `/accounts/${a}`)).json()).toEqual({ result: "archived" });
    const left = await accounts();
    expect(left.filter((x: { isDefault: boolean }) => x.isDefault).map((x: { id: string }) => x.id)).toEqual([b]);
  });
});

describe("bank and card accounts need their last 4 digits", () => {
  it("rejects a bank account without digits and accepts cash without them", async () => {
    const bank = await call(ALICE, "POST", "/accounts", { name: "SCB", kind: "bank", institution: "SCB", numberLast4: null, statementDay: null, dueDay: null });
    expect(bank.status).toBe(400);
    const cash = await call(ALICE, "POST", "/accounts", { name: "เงินสด", kind: "cash", institution: null, numberLast4: null, statementDay: null, dueDay: null });
    expect(cash.status).toBe(201);
  });
});
