import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { statementRowId } from "../../domain/finance/statement-id";
import { ALICE, BOB, caller, createTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let call: ReturnType<typeof caller>;
beforeAll(async () => { t = await createTestDb(); call = caller(t); }, 30000);
afterAll(async () => { await t.pg.close(); });
beforeEach(async () => { await t.reset(); });

const expense = { amount: 120, merchantName: "กาแฟ", expenseDate: "2026-10-02", category: "อาหาร", paymentMethod: "เงินสด", source: "web", status: "confirmed", note: null };
const income = { amount: 30000, incomeDate: "2026-10-01", incomeType: "เงินเดือน", note: null };
const account = async (user: string, name: string) => (await t.pg.query<{ id: string }>("insert into financial_accounts(user_id,name) values($1,$2) returning id", [user, name])).rows[0].id;

describe("auth", () => {
  it.each([["GET", "/expenses"], ["POST", "/expenses"], ["GET", "/incomes"], ["POST", "/statements/import"]])("%s %s without a session is 401", async (method, path) => {
    expect((await call(null, method, path, method === "POST" ? {} : undefined)).status).toBe(401);
  });
});

describe("expenses", () => {
  it.each([["with an account", true], ["without an account", false]])("saves whether a new expense is already in the typed balance, %s", async (_, withAccount) => {
    await t.pg.exec(`insert into financial_settings(user_id, balance_as_of, current_balance) values ('${ALICE}', '2026-10-02T01:00:00Z', 1000) on conflict (user_id) do update set balance_as_of = excluded.balance_as_of`);
    const accountId = withAccount ? await account(ALICE, "Cash") : undefined;
    const created = await (await call(ALICE, "POST", "/expenses", { ...expense, accountId, balanceTreatment: "included" })).json();
    expect(created.analysis).toMatchObject({ balanceTreatment: "included", accountId: accountId ?? null });
    const [listed] = await (await call(ALICE, "GET", "/expenses")).json();
    expect(Date.parse(listed.analysis.balanceAnchor)).toBe(Date.parse("2026-10-02T01:00:00Z"));
  });

  it("saves neither the expense nor the answer when there is no typed balance to compare with", async () => {
    await t.pg.exec("delete from financial_settings");
    expect((await call(ALICE, "POST", "/expenses", { ...expense, balanceTreatment: "after" })).status).toBe(400);
    expect(await (await call(ALICE, "GET", "/expenses")).json()).toEqual([]);
  });

  it("creates, lists by month, edits and deletes", async () => {
    const created = await (await call(ALICE, "POST", "/expenses", expense)).json();
    expect(created).toMatchObject({ amount: 120, merchantName: "กาแฟ", expenseDate: "2026-10-02", category: "อาหาร", source: "web", status: "confirmed", userId: ALICE });
    await call(ALICE, "POST", "/expenses", { ...expense, expenseDate: "2026-09-30" });

    const october = await (await call(ALICE, "GET", "/expenses?scope=2026-10-01")).json();
    expect(october).toHaveLength(1);
    expect(await (await call(ALICE, "GET", "/expenses?scope=all")).json()).toHaveLength(2);
    expect(await (await call(ALICE, "GET", "/expenses?from=2026-09-30&to=2026-09-30")).json()).toHaveLength(1);

    const edited = await (await call(ALICE, "PATCH", `/expenses/${created.id}`, { amount: 130.5, status: "pending" })).json();
    expect(edited).toMatchObject({ amount: 130.5, status: "pending", merchantName: "กาแฟ" });
    expect(await (await call(ALICE, "GET", "/expenses?scope=pending")).json()).toHaveLength(1);
    expect(await (await call(ALICE, "PATCH", `/expenses/${created.id}`, {})).json()).toBeNull();

    expect((await call(ALICE, "DELETE", `/expenses/${created.id}`)).status).toBe(204);
    expect((await call(ALICE, "DELETE", `/expenses/${created.id}`)).status).toBe(404);
  });

  it("accepts 19.99 and rejects bad input with the form's messages", async () => {
    expect((await call(ALICE, "POST", "/expenses", { ...expense, amount: 19.99 })).status).toBe(201);
    for (const [patch, message] of [[{ amount: 0 }, "amount must be greater than 0"], [{ amount: 10.005 }, "decimal"], [{ amount: 10_000_001 }, "too high"], [{ category: " " }, "category is required"], [{ expenseDate: "2026-02-31" }, "date"], [{ note: "x".repeat(201) }, "note is too long"]] as const) {
      const res = await call(ALICE, "POST", "/expenses", { ...expense, ...patch });
      expect(res.status).toBe(400);
      expect((await res.json()).error.message).toContain(message);
    }
  });

  it("tags the new expense with an account in the same write", async () => {
    const mine = await account(ALICE, "SCB");
    const created = await (await call(ALICE, "POST", "/expenses", { ...expense, accountId: mine })).json();
    const [listed] = await (await call(ALICE, "GET", "/expenses?scope=all")).json();
    expect(listed.id).toBe(created.id);
    expect(listed.analysis).toMatchObject({ accountId: mine, accountName: "SCB", kind: "normal" });
  });

  it("passes the database's reasons through: another user's account is account_not_found", async () => {
    const bobs = await account(BOB, "Bob");
    const res = await call(ALICE, "POST", "/expenses", { ...expense, accountId: bobs });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "BAD_REQUEST", message: "account_not_found", pgCode: "P0001" } });
    expect(await (await call(ALICE, "GET", "/expenses")).json()).toEqual([]);
  });

  it("never shows, edits or deletes another user's expense", async () => {
    const mine = await (await call(ALICE, "POST", "/expenses", expense)).json();
    expect(await (await call(BOB, "GET", "/expenses?scope=all")).json()).toEqual([]);
    expect((await call(BOB, "PATCH", `/expenses/${mine.id}`, { amount: 1 })).status).toBe(404);
    expect((await call(BOB, "DELETE", `/expenses/${mine.id}`)).status).toBe(404);
  });

  it("finds possible duplicates by date and amount, ignoring cancelled and the excluded one", async () => {
    const first = await (await call(ALICE, "POST", "/expenses", expense)).json();
    await call(ALICE, "POST", "/expenses", { ...expense, status: "cancelled" });
    const found = await (await call(ALICE, "GET", "/expenses/duplicates?amount=120&date=2026-10-02")).json();
    expect(found.map((e: { id: string }) => e.id)).toEqual([first.id]);
    expect(await (await call(ALICE, "GET", `/expenses/duplicates?amount=120&date=2026-10-02&excludeId=${first.id}`)).json()).toEqual([]);
  });
});

describe("incomes", () => {
  it("creates, lists by month, edits and deletes", async () => {
    const created = await (await call(ALICE, "POST", "/incomes", income)).json();
    expect(created).toMatchObject({ amount: 30000, incomeType: "เงินเดือน", source: "web" });
    expect(await (await call(ALICE, "GET", "/incomes?month=2026-10-01")).json()).toHaveLength(1);
    expect(await (await call(ALICE, "GET", "/incomes?month=2026-09-01")).json()).toHaveLength(0);
    expect(await (await call(ALICE, "PATCH", `/incomes/${created.id}`, { amount: 31000 })).json()).toMatchObject({ amount: 31000 });
    expect((await call(BOB, "DELETE", `/incomes/${created.id}`)).status).toBe(404);
    expect((await call(ALICE, "DELETE", `/incomes/${created.id}`)).status).toBe(204);
  });
  it("tags an income with an account in the same write", async () => {
    const mine = await account(ALICE, "Cash");
    await call(ALICE, "POST", "/incomes", { ...income, accountId: mine });
    const [listed] = await (await call(ALICE, "GET", "/incomes")).json();
    expect(listed.analysis).toMatchObject({ accountId: mine });
  });
});

describe("statement import", () => {
  const fingerprint = "a".repeat(64);
  const row = (n: number, over: Record<string, unknown> = {}) => ({ key: `1:${n}`, page: 1, date: "2026-09-01", description: `Row ${n}`, amount: 100 + n, direction: "expense", balance: 900, category: "อื่น ๆ", rawText: `01/09/2026 Row ${n}`, ...over });

  it("saves every row in one request and reports a repeat as duplicates", async () => {
    const rows = [row(1), row(2), row(3, { direction: "income", category: "เงินเดือน" })];
    const first = await (await call(ALICE, "POST", "/statements/import", { fingerprint, rows })).json();
    expect(first.results.map((r: { outcome: string }) => r.outcome)).toEqual(["saved", "saved", "saved"]);
    expect(await (await call(ALICE, "GET", "/expenses?scope=all")).json()).toHaveLength(2);
    expect(await (await call(ALICE, "GET", "/incomes")).json()).toHaveLength(1);

    const again = await (await call(ALICE, "POST", "/statements/import", { fingerprint, rows })).json();
    expect(again.results.map((r: { outcome: string }) => r.outcome)).toEqual(["duplicate", "duplicate", "duplicate"]);
    expect(await (await call(ALICE, "GET", "/expenses?scope=all")).json()).toHaveLength(2);
  });

  it("stores the original row and makes imported entries read-only", async () => {
    await call(ALICE, "POST", "/statements/import", { fingerprint, rows: [row(1)] });
    const [saved] = await (await call(ALICE, "GET", "/expenses?scope=all")).json();
    expect(saved).toMatchObject({ source: "import_scb", statementOrigin: { bank: "SCB", fingerprint, row_key: "1:1", raw_text: "01/09/2026 Row 1" } });
    expect(saved.id).toBe(await statementRowId(ALICE, fingerprint, "1:1"));
    const res = await call(ALICE, "PATCH", `/expenses/${saved.id}`, { amount: 5 });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toContain("Statement");
  });

  it("tags new rows, and rows an earlier import left untagged, with the account", async () => {
    const mine = await account(ALICE, "SCB");
    await call(ALICE, "POST", "/statements/import", { fingerprint, rows: [row(1)] });
    await call(ALICE, "POST", "/statements/import", { fingerprint, accountId: mine, rows: [row(1), row(2)] });
    const listed = await (await call(ALICE, "GET", "/expenses?scope=all")).json();
    expect(listed.map((e: { analysis?: { accountId: string } }) => e.analysis?.accountId)).toEqual([mine, mine]);
  });

  it("saves nothing when any row is invalid", async () => {
    const res = await call(ALICE, "POST", "/statements/import", { fingerprint, rows: [row(1), row(2, { amount: -5 })] });
    expect(res.status).toBe(400);
    expect(await (await call(ALICE, "GET", "/expenses?scope=all")).json()).toEqual([]);
  });

  it.each([
    [{ rows: [row(1), row(1)] }, "duplicate"],
    [{ rows: [row(1, { direction: "unknown" })] }, "direction"],
    [{ rows: [row(1, { category: "ไม่มีหมวดนี้" })] }, "expense category"],
    [{ rows: [row(1, { key: "2:1" })] }, "incomplete"],
    [{ rows: [] }, "import"],
    [{ fingerprint: "xyz", rows: [row(1)] }, "import"],
  ])("rejects %o", async (over, message) => {
    const res = await call(ALICE, "POST", "/statements/import", { fingerprint, ...over });
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).toContain(message);
  });

  it("keeps two users' identical files apart", async () => {
    await call(ALICE, "POST", "/statements/import", { fingerprint, rows: [row(1)] });
    const bob = await (await call(BOB, "POST", "/statements/import", { fingerprint, rows: [row(1)] })).json();
    expect(bob.results[0].outcome).toBe("saved");
  });

  it("lists the rows already in the records, including ones this file imported", async () => {
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 101, expenseDate: "2026-09-01", paymentMethod: "โอนเงิน" });
    await call(ALICE, "POST", "/statements/import", { fingerprint, rows: [row(2)] });
    const found = await (await call(ALICE, "POST", "/statements/duplicates", { fingerprint, rows: [{ key: "1:1", date: "2026-09-01", amount: 101, direction: "expense" }, { key: "1:2", date: "2026-09-01", amount: 102, direction: "expense" }] })).json();
    expect(Object.keys(found)).toEqual(["1:1", "1:2"]);
    expect(found["1:1"][0]).toMatchObject({ amount: 101, description: "กาแฟ" });
  });

  const check = async (rows: unknown[], file = fingerprint) => (await call(ALICE, "POST", "/statements/duplicates", { fingerprint: file, rows })).json();
  const query = (n: number, amount: number, over: Record<string, unknown> = {}) => ({ key: `1:${n}`, date: "2026-09-01", amount, direction: "expense", ...over });

  it("tells a row this file saved apart from an entry that only looks the same", async () => {
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 77, expenseDate: "2026-09-01", paymentMethod: null, status: "pending" });
    await call(ALICE, "POST", "/statements/import", { fingerprint, rows: [row(2)] });
    const found = await check([query(1, 77), query(2, 102)]);
    expect(found["1:1"][0]).toMatchObject({ amount: 77, sameFile: false, pending: true, cash: false });
    expect(found["1:2"][0]).toMatchObject({ amount: 102, sameFile: true, pending: false });
    // An overlapping statement is another file: its row may be the same one, but only the user can tell.
    expect((await check([query(2, 102)], "b".repeat(64)))["1:2"][0]).toMatchObject({ sameFile: false });
  });

  it("marks a match with an entry paid in cash, which may be a wrong payment method", async () => {
    const wallet = (await t.pg.query<{ id: string }>("insert into financial_accounts(user_id,name,kind) values($1,'Wallet','cash') returning id", [ALICE])).rows[0].id;
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 50, expenseDate: "2026-09-01" });
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 60, expenseDate: "2026-09-01", paymentMethod: null, accountId: wallet });
    await call(ALICE, "POST", "/incomes", { ...income, amount: 70, incomeDate: "2026-09-01", accountId: wallet });
    const found = await check([query(1, 50), query(2, 60), query(3, 70, { direction: "income" })]);
    expect(["1:1", "1:2", "1:3"].map(key => found[key]?.[0])).toMatchObject([{ amount: 50, cash: true }, { amount: 60, cash: true }, { amount: 70, cash: true }]);
  });

  it("matches an entry that is not cash first, whichever was saved first", async () => {
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 80, expenseDate: "2026-09-01" });
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 80, expenseDate: "2026-09-01", paymentMethod: "โอนเงิน" });
    const found = await check([query(1, 80), query(2, 80), query(3, 80)]);
    expect(Object.keys(found)).toEqual(["1:1", "1:2"]);
    expect([found["1:1"][0].cash, found["1:2"][0].cash]).toEqual([false, true]);
  });

  it("still recognises this file's own row after it is moved to a cash account", async () => {
    const wallet = (await t.pg.query<{ id: string }>("insert into financial_accounts(user_id,name,kind) values($1,'Wallet','cash') returning id", [ALICE])).rows[0].id;
    await call(ALICE, "POST", "/statements/import", { fingerprint, accountId: wallet, rows: [row(1)] });
    expect((await check([query(1, 101)]))["1:1"][0]).toMatchObject({ sameFile: true });
  });

  it("counts each existing record once, so a second identical row stays new", async () => {
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 25, expenseDate: "2026-09-01", paymentMethod: "โอนเงิน" });
    const rows = [{ key: "1:1", date: "2026-09-01", amount: 25, direction: "expense" }, { key: "1:2", date: "2026-09-01", amount: 25, direction: "expense" }];
    const found = await (await call(ALICE, "POST", "/statements/duplicates", { fingerprint, rows })).json();
    expect(Object.keys(found)).toEqual(["1:1"]);
  });

  it("does not match a record whose time differs by more than a minute", async () => {
    await call(ALICE, "POST", "/expenses", { ...expense, amount: 40, expenseDate: "2026-09-01", paymentMethod: "โอนเงิน", occurredAt: "2026-09-01T09:00:00+07:00" });
    const at = (occurredAt: string) => [{ key: "1:1", date: "2026-09-01", amount: 40, direction: "expense", occurredAt }];
    expect(Object.keys(await (await call(ALICE, "POST", "/statements/duplicates", { fingerprint, rows: at("2026-09-01T09:00:30+07:00") })).json())).toEqual(["1:1"]);
    expect(await (await call(ALICE, "POST", "/statements/duplicates", { fingerprint, rows: at("2026-09-01T14:00:00+07:00") })).json()).toEqual({});
  });
});
