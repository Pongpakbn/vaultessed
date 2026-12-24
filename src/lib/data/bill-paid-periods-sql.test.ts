import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ALICE, caller, createTestDb, type TestDb } from "../../server/__tests__/helpers/test-db";
import type { RecurringBill } from "../../types/finance";

const file = (path: string) => readFileSync(new URL(`../../../supabase/${path}`, import.meta.url), "utf8");
const MIGRATION = file("migrations/053_bill_paid_periods.sql");
const [CHECKS, REOPENED] = file("verify/053_bill_paid_periods.sql").split(/;\n/).filter((part) => part.includes("select"));
const BEFORE = file("verify/053_before_bill_paid_periods.sql");
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [LEDGER, LEGACY, UNPAID, WEEKLY, CARD] = [1, 2, 3, 4, 5].map(id);

let t: TestDb;
let call: ReturnType<typeof caller>;
/** An expense that pays `bill` for `due`, written the way the ledger looked before 053. */
const oldPayment = (bill: string, due: string) => t.pg.exec(`
  with paid as (insert into expenses(user_id,amount,expense_date) values ('${ALICE}',100,'${due}') returning id)
  insert into bill_payments(user_id,bill_id,expense_id,due_date) select '${ALICE}','${bill}',id,'${due}' from paid`);
const bills = async () => (await (await call(ALICE, "GET", "/bills")).json()) as RecurringBill[];
const bill = async (billId: string) => (await bills()).find((b) => b.id === billId)!;
const stored = async () => (await t.pg.query("select id,last_paid_due_date::text,payment_legacy_floor::text,settled_through::text from recurring_bills order by id")).rows;

beforeAll(async () => {
  t = await createTestDb();
  call = caller(t);
  // Back to the schema before 053: no new columns, and the payment function from 047.
  await t.pg.exec("alter table bill_payments drop column covers_from, drop column covers_to; alter table recurring_bills drop column settled_through; drop function bill_period(text,date)");
  await t.pg.exec(file("migrations/047_bills_cards_accounts.sql"));
  await t.pg.exec(`
    insert into financial_accounts(id,user_id,name,kind) values ('${id(50)}','${ALICE}','Bank','bank'),('${id(51)}','${ALICE}','Card','credit_card');
    insert into recurring_bills(id,user_id,name,amount,frequency,due_day,created_at,last_paid_due_date,payment_legacy_floor,card_account_id) values
    ('${LEDGER}','${ALICE}','Ledger',100,'monthly',15,'2025-06-01','2025-12-15',null,null),
    ('${LEGACY}','${ALICE}','Legacy',100,'monthly',15,'2025-01-01','2025-06-15','2025-06-15',null),
    ('${UNPAID}','${ALICE}','Unpaid',100,'monthly',15,'2025-10-01',null,null,null),
    ('${WEEKLY}','${ALICE}','Weekly',100,'weekly',1,'2025-12-01','2025-12-15',null,null),
    ('${CARD}','${ALICE}','Card',100,'monthly',25,'2025-11-01','2025-12-25',null,'${id(51)}')`);
  for (const due of ["2025-09-15", "2025-10-15", "2025-12-15"]) await oldPayment(LEDGER, due); // November's payment was removed
  for (const due of ["2025-12-08", "2025-12-15"]) await oldPayment(WEEKLY, due);
  // A card payment whose bill was later unlinked from the card: the transfer guard would refuse to touch this row.
  await t.pg.exec(`
    insert into expenses(id,user_id,amount,expense_date) values ('${id(60)}','${ALICE}',100,'2025-12-25');
    insert into account_transfers(id,user_id,from_account_id,to_account_id,amount,transfer_date,expense_id) values ('${id(61)}','${ALICE}','${id(50)}','${id(51)}',100,'2025-12-25','${id(60)}');
    insert into transaction_annotations(user_id,expense_id,kind,transfer_id,account_id) values ('${ALICE}','${id(60)}','transfer','${id(61)}','${id(50)}');
    insert into bill_payments(user_id,bill_id,expense_id,due_date) values ('${ALICE}','${CARD}','${id(60)}','2025-12-25');
    update recurring_bills set card_account_id=null where id='${CARD}'`);
}, 30000);
afterAll(async () => { await t.pg.close(); });

describe("before 053", () => {
  it("the new app still lists, edits and pays bills", async () => {
    expect(await bill(LEDGER)).toMatchObject({ lastPaidDueDate: "2025-12-15" });
    expect(await bill(LEDGER)).not.toHaveProperty("paidPeriods");
    expect((await call(ALICE, "PATCH", `/bills/${UNPAID}`, { dueDay: 20 })).status).toBe(200);
    expect((await call(ALICE, "PATCH", `/bills/${UNPAID}`, { dueDay: 15 })).status).toBe(200);
  });
  it("the check to run first only reads, and lists the periods that will come back", async () => {
    await t.pg.exec("begin transaction read only");
    const { rows } = await t.pg.query<{ bill_id: string; unpaid_from: Date }>(BEFORE).finally(() => t.pg.exec("rollback"));
    expect(rows.map((row) => [row.bill_id, row.unpaid_from.toISOString().slice(0, 10)])).toEqual([[LEDGER, "2025-11-01"]]);
  });
});

describe("053 bill paid periods", () => {
  it("keeps every payment and the old columns, and fills the periods", async () => {
    const old = "select id,bill_id,expense_id,due_date::text,created_at from bill_payments order by id";
    const oldBills = "select id,last_paid_due_date::text,payment_legacy_floor::text,due_day,amount from recurring_bills order by id";
    const before = [(await t.pg.query(old)).rows, (await t.pg.query(oldBills)).rows];
    await t.pg.exec(MIGRATION);
    expect([(await t.pg.query(old)).rows, (await t.pg.query(oldBills)).rows]).toEqual(before);
    expect((await t.pg.query(CHECKS)).rows).toEqual([{ columns_present: true, payments_cover_their_due_date: true, triggers_enabled: true, helper_not_callable_directly: true, bot_rpc_unchanged: true }]);
    expect((await bill(WEEKLY)).paidPeriods).toEqual([
      { dueDate: "2025-12-08", from: "2025-12-08", to: "2025-12-14", amount: 100 },
      { dueDate: "2025-12-15", from: "2025-12-15", to: "2025-12-21", amount: 100 },
    ]);
  });

  it("keeps history from before the first recorded payment settled, and settles nothing on an unpaid bill", async () => {
    expect((await bill(LEDGER)).settledThrough).toBe("2025-08-31");
    expect((await bill(LEGACY)).settledThrough).toBe("2025-06-30");
    expect((await bill(UNPAID)).settledThrough).toBeNull();
  });

  it("lists the periods that show as unpaid again", async () => {
    const { rows } = await t.pg.query<{ bill_id: string; unpaid_from: Date }>(REOPENED);
    expect(rows.map((row) => [row.bill_id, row.unpaid_from.toISOString().slice(0, 10)])).toEqual([[LEDGER, "2025-11-01"]]);
  });

  it("settled_through clears a listed period that was never owed", async () => {
    await t.pg.exec(`begin; update recurring_bills set settled_through='2025-11-30' where id='${LEDGER}'`);
    const { rows } = await t.pg.query(REOPENED).finally(() => t.pg.exec("rollback"));
    expect(rows).toEqual([]);
  });

  it("can run again without settling an unpaid occurrence from before the first payment", async () => {
    // December first, October and November still unpaid.
    const paid = await call(ALICE, "POST", `/bills/${UNPAID}/payments`, { kind: "new", dueDate: "2025-12-15", amount: 100, paidOn: "2025-12-15" });
    expect(paid.status).toBe(201);
    const before = await stored();
    await t.pg.exec(MIGRATION);
    expect(await stored()).toEqual(before);
    expect((await bill(UNPAID)).settledThrough).toBeNull();
  });

  it("paying an older occurrence does not move the paid-through date back", async () => {
    expect((await call(ALICE, "POST", `/bills/${LEDGER}/payments`, { kind: "new", dueDate: "2025-11-15", amount: 100, paidOn: "2025-12-15" })).status).toBe(201);
    expect((await bill(LEDGER)).lastPaidDueDate).toBe("2025-12-15");
  });

  it.each([[LEDGER, "2025-08-15"], [LEGACY, "2025-06-20"], [LEDGER, "2025-10-31"]])("refuses to pay a settled period again (%s %s)", async (billId, dueDate) => {
    const res = await call(ALICE, "POST", `/bills/${billId}/payments`, { kind: "new", dueDate, amount: 100, paidOn: "2025-12-15" });
    expect((await res.json()).error.message).toMatch(/already_paid/);
  });

  it("does not use auth.uid() directly", () => { expect(MIGRATION).not.toContain("auth.uid()"); });
});
