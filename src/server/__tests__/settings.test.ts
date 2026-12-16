import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ALICE, BOB, caller, createTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let call: ReturnType<typeof caller>;
beforeAll(async () => { t = await createTestDb(); call = caller(t); }, 30000);
afterAll(async () => { await t.pg.close(); });
beforeEach(async () => { await t.reset(); await t.pg.exec("truncate budgets, financial_settings, profiles cascade"); });

describe("auth", () => {
  it.each([["GET", "/budgets?month=2026-10-01"], ["GET", "/settings"], ["GET", "/profile"], ["PUT", "/settings"]])("%s %s without a session is 401", async (m, p) => {
    expect((await call(null, m, p, m === "PUT" ? {} : undefined)).status).toBe(401);
  });
});

describe("budgets", () => {
  const budget = (over: Record<string, unknown> = {}) => ({ category: "อาหาร", monthStart: "2026-10-01", amount: 5000, ...over });
  const month = async (m = "2026-10-01", user = ALICE) => (await call(user, "GET", `/budgets?month=${m}`)).json();

  it("creates, lists by category for the month, updates and deletes", async () => {
    await call(ALICE, "POST", "/budgets", budget({ category: "เดินทาง", amount: 1000 }));
    const made = await call(ALICE, "POST", "/budgets", budget());
    expect(made.status).toBe(201);
    await call(ALICE, "POST", "/budgets", budget({ monthStart: "2026-11-01" }));
    const october = await month();
    expect(october.map((b: { category: string }) => b.category)).toEqual(["อาหาร", "เดินทาง"].sort());
    const id = (await made.json()).id;
    expect(await (await call(ALICE, "PATCH", `/budgets/${id}`, { amount: 6000 })).json()).toMatchObject({ amount: 6000, category: "อาหาร" });
    expect(await (await call(ALICE, "PATCH", `/budgets/${id}`, {})).json()).toBeNull();
    expect((await call(ALICE, "DELETE", `/budgets/${id}`)).status).toBe(204);
    expect((await call(ALICE, "DELETE", `/budgets/${id}`)).status).toBe(404);
  });
  it("refuses a second budget for the same category and month with 409", async () => {
    await call(ALICE, "POST", "/budgets", budget());
    const dup = await call(ALICE, "POST", "/budgets", budget());
    expect(dup.status).toBe(409);
    expect((await dup.json()).error.pgCode).toBe("23505");
  });
  it("rejects bad input", async () => {
    for (const over of [{ monthStart: "2026-10-15" }, { amount: 0 }, { amount: 20_000_000 }, { amount: 1.005 }, { category: " " }]) expect((await call(ALICE, "POST", "/budgets", budget(over))).status).toBe(400);
    expect((await call(ALICE, "GET", "/budgets?month=2026-10-15")).status).toBe(400);
  });
  it("keeps budgets private to their owner", async () => {
    const id = (await (await call(ALICE, "POST", "/budgets", budget())).json()).id;
    expect(await month("2026-10-01", BOB)).toEqual([]);
    expect((await call(BOB, "PATCH", `/budgets/${id}`, { amount: 1 })).status).toBe(404);
    expect((await call(BOB, "DELETE", `/budgets/${id}`)).status).toBe(404);
  });
  it("copies only the categories missing from the next month", async () => {
    await call(ALICE, "POST", "/budgets", budget());
    await call(ALICE, "POST", "/budgets", budget({ category: "เดินทาง", amount: 800 }));
    await call(ALICE, "POST", "/budgets", budget({ monthStart: "2026-11-01", amount: 111 }));
    expect(await (await call(ALICE, "POST", "/budgets/copy-previous", { month: "2026-11-01" })).json()).toEqual({ count: 1 });
    const november = await month("2026-11-01");
    expect(november).toMatchObject([{ category: "อาหาร", amount: 111 }, { category: "เดินทาง", amount: 800 }]);
    expect((await call(ALICE, "POST", "/budgets/copy-previous", { month: "2026-11-02" })).status).toBe(400);
  });
});

describe("financial settings", () => {
  const input = (over: Record<string, unknown> = {}) => ({ currentBalance: 12000.5, balanceAsOf: new Date(Date.now() - 60_000).toISOString(), safetyBuffer: 1000, plannedSavings: 500, incomeDay: 25, nextIncomeDate: null, nextIncomeAmount: 30000, ...over });

  it("is null before the first save, then saves, restates and isolates per user", async () => {
    expect(await (await call(ALICE, "GET", "/settings")).json()).toBeNull();
    const saved = await call(ALICE, "PUT", "/settings", input());
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ currentBalance: 12000.5, safetyBuffer: 1000, plannedSavings: 500, incomeDay: 25, nextIncomeAmount: 30000, nextIncomeDate: null, balanceSource: "manual" });
    expect(await (await call(ALICE, "PUT", "/settings", input({ currentBalance: -50, incomeDay: null, nextIncomeDate: "2026-12-01" }))).json()).toMatchObject({ currentBalance: -50, incomeDay: null, nextIncomeDate: "2026-12-01" });
    expect(await (await call(BOB, "GET", "/settings")).json()).toBeNull();
  });
  it("stores no next-income date while a monthly payday is set", async () => {
    expect(await (await call(ALICE, "PUT", "/settings", input({ incomeDay: 5, nextIncomeDate: "2026-12-01" }))).json()).toMatchObject({ incomeDay: 5, nextIncomeDate: null });
  });
  it("rejects bad settings with the form's messages", async () => {
    for (const [over, message] of [
      [{ currentBalance: 1_000_000_000 }, "ยอดเงินปัจจุบัน"], [{ safetyBuffer: -1 }, "เงินสำรองขั้นต่ำ"], [{ plannedSavings: -1 }, "เงินออมตามแผน"], [{ incomeDay: 32 }, "1–31"],
      [{ nextIncomeAmount: 0 }, "รายรับครั้งถัดไป"], [{ balanceAsOf: new Date(Date.now() + 3_600_000).toISOString() }, "ไม่อยู่ในอนาคต"], [{ balanceAsOf: "2026-02-30T10:00:00Z" }, "เวลาที่ตรวจยอด"],
    ] as const) {
      const res = await call(ALICE, "PUT", "/settings", input(over));
      expect(res.status).toBe(400);
      expect(JSON.stringify(await res.json())).toContain(message);
    }
  });
  it("changes preferences without restating the balance, and the balance without touching preferences", async () => {
    expect((await call(ALICE, "PATCH", "/settings/preferences", { safetyBuffer: 1, plannedSavings: 1 })).status).toBe(404);
    expect((await call(ALICE, "PATCH", "/settings/balance", { currentBalance: 1, balanceAsOf: new Date().toISOString() })).status).toBe(404);
    const first = await (await call(ALICE, "PUT", "/settings", input())).json();

    const prefs = await (await call(ALICE, "PATCH", "/settings/preferences", { safetyBuffer: 2000, plannedSavings: 0, incomeDay: null, nextIncomeDate: "2026-12-05", nextIncomeAmount: null })).json();
    expect(prefs).toMatchObject({ safetyBuffer: 2000, plannedSavings: 0, incomeDay: null, nextIncomeDate: "2026-12-05", nextIncomeAmount: null, currentBalance: 12000.5, balanceAsOf: first.balanceAsOf });

    const at = new Date(Date.now() - 1000).toISOString();
    const balance = await (await call(ALICE, "PATCH", "/settings/balance", { currentBalance: 99, balanceAsOf: at })).json();
    expect(balance).toMatchObject({ currentBalance: 99, safetyBuffer: 2000, nextIncomeDate: "2026-12-05" });
    expect(new Date(balance.balanceAsOf).toISOString()).toBe(at);
  });
  it("chooses where the balance comes from and keeps the typed one", async () => {
    await call(ALICE, "PUT", "/settings", input());
    expect(await (await call(ALICE, "PUT", "/settings/balance-source", { source: "accounts" })).json()).toMatchObject({ balanceSource: "accounts", currentBalance: 12000.5 });
    expect(await (await call(ALICE, "PUT", "/settings/balance-source", { source: "manual" })).json()).toMatchObject({ balanceSource: "manual" });
    expect((await call(ALICE, "PUT", "/settings/balance-source", { source: "other" })).status).toBe(400);
    expect((await call(BOB, "PUT", "/settings/balance-source", { source: "accounts" })).status).toBe(404);
  });
});

describe("profile", () => {
  const ME = { id: ALICE, email: "somchai@example.com", displayName: "  " };
  it("is null until ensured, then named from the account, and never overwritten", async () => {
    expect(await (await call(ALICE, "GET", "/profile")).json()).toBeNull();
    const made = await (await call(ALICE, "POST", "/profile", undefined, ME)).json();
    expect(made).toMatchObject({ id: ALICE, displayName: "somchai", username: null });
    expect(await (await call(ALICE, "POST", "/profile", undefined, { ...ME, displayName: "Other" })).json()).toMatchObject({ displayName: "somchai" });
  });
  it("renames, trims, and rejects empty or long names", async () => {
    expect((await call(ALICE, "PATCH", "/profile", { displayName: "x" })).status).toBe(404);
    await call(ALICE, "POST", "/profile", undefined, ME);
    expect(await (await call(ALICE, "PATCH", "/profile", { displayName: "  Somchai  " })).json()).toMatchObject({ displayName: "Somchai" });
    for (const displayName of ["  ", "x".repeat(101)]) expect((await call(ALICE, "PATCH", "/profile", { displayName })).status).toBe(400);
    expect(await (await call(BOB, "GET", "/profile")).json()).toBeNull();
  });
});
