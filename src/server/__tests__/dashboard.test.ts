import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { composeSnapshot, type SnapshotInputs } from "../../domain/finance/snapshot";
import { ALICE, BOB, caller, createTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
let call: ReturnType<typeof caller>;
beforeAll(async () => { t = await createTestDb(); call = caller(t); }, 30000);
afterAll(async () => { await t.pg.close(); });
beforeEach(async () => { await t.reset(); await t.pg.exec("truncate budgets, financial_settings, installment_payments, installment_plans, recurring_bills cascade"); });

const NOW = new Date("2026-10-03T03:00:00.000Z"); // 10:00 Bangkok
const TODAY = new Date();
const thisMonth = `${new Date(TODAY.getTime() + 7 * 3_600_000).toISOString().slice(0, 7)}-01`;

const exp = (id: string, amount: number, date: string, status = "confirmed", user = ALICE) => t.pg.exec(`insert into expenses(id,user_id,amount,expense_date,category,status,created_at) values ('${id}','${user}',${amount},'${date}','อาหาร','${status}','${date}T10:00:00Z')`);
const inc = (id: string, amount: number, date: string, user = ALICE) => t.pg.exec(`insert into incomes(id,user_id,amount,income_date,income_type,created_at) values ('${id}','${user}',${amount},'${date}','เงินเดือน','${date}T10:00:00Z')`);
const snapshot = async (month: string, user = ALICE) => { const res = await call(user, "GET", `/dashboard/snapshot?month=${month}`); expect(res.status).toBe(200); return (await res.json()) as SnapshotInputs; };
const ids = (xs: { id: string }[]) => xs.map((x) => x.id).sort();
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The October fixture the dashboard's own tests have always used. */
async function october(settings = true) {
  await exp(u(1), 120, "2026-10-02");
  await exp(u(2), 500, "2026-10-03", "pending");
  await exp(u(3), 999, "2026-10-03", "cancelled");
  await exp(u(4), 80, "2026-09-15");
  await inc(u(11), 45000, "2026-10-01");
  await inc(u(12), 3000, "2026-09-20");
  await t.pg.exec(`insert into recurring_bills(user_id,name,amount,due_day,category,is_active,created_at,updated_at) values ('${ALICE}','ค่าไฟ',800,28,'สาธารณูปโภค',true,'2026-01-01','2026-01-01'),('${ALICE}','เน็ตเก่า',599,5,'สาธารณูปโภค',false,'2026-01-01','2026-01-01')`);
  if (settings) await t.pg.exec(`insert into financial_settings(user_id,current_balance,safety_buffer,next_income_date,next_income_amount,created_at,updated_at) values ('${ALICE}',10000,2000,'2026-11-01',45000,'2026-01-01','2026-01-01')`);
}

describe("GET /dashboard/snapshot", () => {
  it("needs a session and a first-of-month", async () => {
    expect((await call(null, "GET", "/dashboard/snapshot?month=2026-10-01")).status).toBe(401);
    expect((await call(ALICE, "GET", "/dashboard/snapshot?month=2026-10-15")).status).toBe(400);
    expect((await call(ALICE, "GET", "/dashboard/snapshot")).status).toBe(400);
  });
  it("returns only the caller's rows", async () => {
    await october();
    await exp(u(5), 7, "2026-10-04", "confirmed", BOB);
    const mine = await snapshot("2026-10-01");
    expect(ids(mine.expenses)).not.toContain(u(5));
    const bobs = await snapshot("2026-10-01", BOB);
    expect(ids(bobs.expenses)).toEqual([u(5)]);
    expect(bobs.bills).toEqual([]);
    expect(bobs.settings).toBeNull();
  });
  it("reads 12 months of history plus pending rows of any date", async () => {
    await exp(u(1), 10, "2020-10-31");
    await exp(u(2), 10, "2020-05-01", "pending");
    await exp(u(3), 10, thisMonth);
    await inc(u(11), 10, "2020-10-31");
    await inc(u(12), 10, thisMonth);
    const snap = await snapshot(thisMonth);
    expect(ids(snap.expenses)).toEqual([u(2), u(3)]);
    expect(ids(snap.incomes)).toEqual([u(12)]);
  });
  it("reaches back to the stated balance day so the live balance stays exact", async () => {
    await t.pg.exec(`insert into financial_settings(user_id,current_balance,balance_as_of,safety_buffer) values ('${ALICE}',10000,'2020-03-10T05:00:00Z',0)`);
    await exp(u(1), 300, "2020-04-01");
    await exp(u(2), 300, "2020-02-01");
    const snap = await snapshot(thisMonth);
    expect(snap.from).toBe("2020-03-10");
    expect(ids(snap.expenses)).toEqual([u(1)]);
  });
  it("reaches back to the oldest opening balance of a visible account when the balance comes from accounts", async () => {
    await call(ALICE, "POST", "/accounts", { name: "SCB", kind: "bank", institution: null, numberLast4: "1234", statementDay: null, dueDay: null });
    const acc = (await (await call(ALICE, "GET", "/accounts")).json())[0].id;
    await call(ALICE, "PUT", `/accounts/${acc}/opening-balance`, { balance: 100, date: "2019-05-05" });
    expect((await snapshot(thisMonth)).from).toBe("2019-05-05");
  });
});

describe("the snapshot worked out from those rows", () => {
  const compose = async (month = "2026-10-01") => composeSnapshot(await snapshot(month), month, NOW);

  it("computes the month metrics with the dashboard's status rules", async () => {
    await october();
    const snap = await compose();
    expect(snap.monthlyIncome).toBe(45000);
    expect(snap.monthlyExpense).toBe(120); // confirmed only — pending/cancelled/September excluded
    expect(snap.monthlyBalance).toBe(44880);
    expect(snap.categoryExpense).toEqual([{ category: "อาหาร", total: 120 }]);
    expect(snap.pendingExpenses.map((e) => e.id)).toEqual([u(2)]);
    expect(snap.incomeFlow).toEqual({ entryCount: 1, previousTotal: 3000, changeRatio: 14 });
    expect(snap.expenseFlow).toEqual({ entryCount: 1, previousTotal: 80, changeRatio: 0.5 });
  });
  it("computes upcoming bills (active only) and safe-to-spend", async () => {
    await october();
    const snap = await compose();
    expect(snap.upcomingBills.map((b) => b.name)).toEqual(["ค่าไฟ"]);
    // No balance_as_of in the fixture: updated_at (1 Jan) stands in, so every later entry adjusts the stated 10000:
    // − 120 − 80 (confirmed) + 45000 + 3000 (incomes) = live 57800, + 45000 income ahead − 800 bill − 2000 buffer.
    expect(snap.safeToSpend?.liveBalance).toBe(57800);
    expect(snap.safeToSpend?.safeToSpend).toBe(47800);
  });
  it("reserves finite installment terms until linked, without counting their Statement expense twice", async () => {
    await october();
    const baseline = await compose();
    await t.pg.exec(`insert into installment_plans(id,user_id,name,is_active,terms) values ('${u(30)}','${ALICE}','SPayLater',true,'[{"dueDate":"2026-10-05","amount":120},{"dueDate":"2026-11-05","amount":500}]')`);
    const reserved = await compose();
    expect(reserved.safeToSpend!.safeToSpend).toBe(baseline.safeToSpend!.safeToSpend - 120);
    await t.pg.exec(`insert into installment_payments(user_id,plan_id,due_date,expense_id) values ('${ALICE}','${u(30)}','2026-10-05','${u(1)}')`);
    const paid = await compose();
    expect(paid.safeToSpend!.safeToSpend).toBe(baseline.safeToSpend!.safeToSpend);
    expect(paid.monthlyExpense).toBe(baseline.monthlyExpense);
    expect(paid.installmentDues!.map((term) => term.dueDate)).toEqual(["2026-11-05"]);
  });
  it("gives no safe-to-spend before settings exist, and zero totals for an empty month", async () => {
    await october(false);
    const snap = await compose();
    expect(snap.financialSettings).toBeNull();
    expect(snap.safeToSpend).toBeNull();
    expect(snap.monthlyIncome).toBe(45000);

    await t.reset();
    const empty = await compose("2026-01-01");
    expect(empty).toMatchObject({ monthlyIncome: 0, monthlyExpense: 0, monthlyBalance: 0, pendingExpenses: [], categoryExpense: [] });
    expect(empty.incomeFlow).toEqual({ entryCount: 0, previousTotal: 0, changeRatio: null });
  });
  it("shows the accounts total, and no number at all while it cannot be worked out", async () => {
    await october();
    await t.pg.exec(`update financial_settings set balance_source = 'accounts' where user_id = '${ALICE}'`);
    const unready = await compose();
    expect(unready.accountsTotal?.status).not.toBe("ready");
    expect(unready.safeToSpend).toBeNull();
  });
});
