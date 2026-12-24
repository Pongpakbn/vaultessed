import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { composeSnapshot, type SnapshotInputs } from "../../domain/finance/snapshot";
import { nextDueDateISO } from "../../lib/finance-calc";
import type { RecurringBill } from "../../types/finance";
import { ALICE, caller, createTestDb, type TestDb } from "./helpers/test-db";

// The guide's scenario: 30,000 typed in on 23 Dec, 5,000 reserve, payday on the 25th, today 24 Dec. Made-up numbers.
const NOW = new Date("2025-12-24T12:00:00+07:00");
const INTERNET = "00000000-0000-4000-8000-000000000001";
const GYM = "00000000-0000-4000-8000-000000000002";

let t: TestDb;
let call: ReturnType<typeof caller>;
beforeAll(async () => { t = await createTestDb(); call = caller(t); }, 30000);
afterAll(async () => { await t.pg.close(); });
beforeEach(async () => {
  await t.reset();
  await t.pg.exec(`
    insert into financial_settings(user_id,current_balance,balance_as_of,safety_buffer,income_day,next_income_amount) values ('${ALICE}',30000,'2025-12-23T08:00:00+07:00',5000,25,45000);
    insert into recurring_bills(id,user_id,name,amount,due_day,created_at) values
      ('${INTERNET}','${ALICE}','Internet',590,15,'2025-10-01T09:00:00+07:00'),
      ('${GYM}','${ALICE}','Gym',1000,5,'2025-10-01T09:00:00+07:00')`);
});

const pay = async (billId: string, dueDate: string) => {
  const res = await call(ALICE, "POST", `/bills/${billId}/payments`, { kind: "new", dueDate, amount: billId === GYM ? 1000 : 590, paidOn: "2025-12-24" });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json()).id as string;
};
const change = async (billId: string, patch: Record<string, unknown>) => {
  const res = await call(ALICE, "PATCH", `/bills/${billId}`, patch);
  expect(res.status).toBe(200);
  return (await res.json()) as RecurringBill;
};
const money = async () => {
  const inputs = (await (await call(ALICE, "GET", "/dashboard/snapshot?month=2025-12-01")).json()) as SnapshotInputs;
  const { safeToSpend, upcomingBills } = composeSnapshot(inputs, "2025-12-01", NOW).safeToSpend!;
  return { safeToSpend, setAside: upcomingBills };
};
const nextDue = async (billId: string) => {
  const bills = (await (await call(ALICE, "GET", "/bills")).json()) as RecurringBill[];
  return nextDueDateISO(bills.find((b) => b.id === billId)!, NOW);
};

describe("removing the payment of one occurrence", () => {
  it("starts from the guide's numbers", async () => {
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 4770 });
  });

  it.each(["deleted", "cancelled"])("brings an older occurrence back when its expense is %s, and only that one", async (how) => {
    const october = await pay(INTERNET, "2025-10-15");
    await pay(INTERNET, "2025-11-15");
    await pay(INTERNET, "2025-12-15");
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 3000 });

    if (how === "deleted") expect((await call(ALICE, "DELETE", `/expenses/${october}`)).status).toBe(204);
    else await t.pg.exec(`update expenses set status='cancelled' where id='${october}'`);
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 3590 });
    expect(await nextDue(INTERNET)).toBe("2025-10-15");

    // The occurrence that came back can be paid again, once.
    await pay(INTERNET, "2025-10-15");
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 3000 });
    expect(await nextDue(INTERNET)).toBe("2026-01-15");
    const again = await call(ALICE, "POST", `/bills/${INTERNET}/payments`, { kind: "new", dueDate: "2025-10-15", amount: 590, paidOn: "2025-12-24" });
    expect((await again.json()).error.message).toMatch(/already_paid/);
  });

  it("still brings the latest occurrence back when that payment is deleted", async () => {
    await pay(INTERNET, "2025-10-15");
    await pay(INTERNET, "2025-11-15");
    const december = await pay(INTERNET, "2025-12-15");
    await call(ALICE, "DELETE", `/expenses/${december}`);
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 3590 });
    expect(await nextDue(INTERNET)).toBe("2025-12-15");
  });

  it("keeps older unpaid occurrences when a later one is paid first", async () => {
    await pay(GYM, "2025-12-05");
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 3770 });
    expect(await nextDue(GYM)).toBe("2025-10-05");
  });
});

describe("changing the schedule of a paid bill", () => {
  const payInternetToDecember = async () => { for (const due of ["2025-10-15", "2025-11-15", "2025-12-15"]) await pay(INTERNET, due); };

  it.each([[25, "2026-01-25"], [3, "2026-01-03"], [31, "2026-01-31"]])("moving the due day to %i keeps the paid months paid", async (dueDay, next) => {
    await payInternetToDecember();
    const before = await money();
    await change(INTERNET, { dueDay });
    expect(await money()).toEqual(before);
    expect(await nextDue(INTERNET)).toBe(next);
    await change(INTERNET, { dueDay: 15 });
    expect(await money()).toEqual(before);
    expect(await nextDue(INTERNET)).toBe("2026-01-15");
  });

  it("refuses to pay a month twice after the due day moved", async () => {
    await payInternetToDecember();
    await change(INTERNET, { dueDay: 25 });
    const res = await call(ALICE, "POST", `/bills/${INTERNET}/payments`, { kind: "new", dueDate: "2025-12-25", amount: 590, paidOn: "2025-12-24" });
    expect((await res.json()).error.message).toMatch(/already_paid/);
  });

  it("asks for a deleted month once, on the new day", async () => {
    const october = await pay(INTERNET, "2025-10-15");
    await pay(INTERNET, "2025-11-15");
    await pay(INTERNET, "2025-12-15");
    await call(ALICE, "DELETE", `/expenses/${october}`);
    await change(INTERNET, { dueDay: 25 });
    expect(await money()).toEqual({ safeToSpend: 20230, setAside: 3590 });
    expect(await nextDue(INTERNET)).toBe("2025-10-25");
  });

  it("does not invent a debt in the month the bill was created", async () => {
    // Created on 10 Oct with day 5, so November was the first bill. Day 15 must not add 15 Oct.
    await t.pg.exec(`update recurring_bills set created_at='2025-10-10T09:00:00+07:00' where id='${GYM}'`);
    await pay(GYM, "2025-11-05");
    await pay(GYM, "2025-12-05");
    await change(GYM, { dueDay: 15 });
    expect(await nextDue(GYM)).toBe("2026-01-15");
  });

  it("monthly to weekly: the paid months stay paid, the next week after them is due", async () => {
    await payInternetToDecember();
    await change(INTERNET, { frequency: "weekly", dueDay: 1 });
    expect(await nextDue(INTERNET)).toBe("2026-01-05");
  });

  it("monthly to yearly: a paid month settles this year's date", async () => {
    await payInternetToDecember();
    await change(INTERNET, { frequency: "yearly", dueDay: 20, dueMonth: 12 });
    expect(await nextDue(INTERNET)).toBe("2026-12-20");
  });

  it("weekly: moving the weekday keeps the paid week paid", async () => {
    await change(INTERNET, { frequency: "weekly", dueDay: 1 });
    await t.pg.exec(`update recurring_bills set created_at='2025-12-15T09:00:00+07:00' where id='${INTERNET}'`);
    await pay(INTERNET, "2025-12-15");
    await pay(INTERNET, "2025-12-22");
    await change(INTERNET, { frequency: "weekly", dueDay: 5 });
    expect(await nextDue(INTERNET)).toBe("2026-01-02");
  });

  it("an unpaid bill just follows its new day", async () => {
    await change(INTERNET, { dueDay: 20 });
    expect(await nextDue(INTERNET)).toBe("2025-10-20");
  });
});

it("a paused bill that is turned on again asks for the months in between, as before", async () => {
  await pay(INTERNET, "2025-10-15");
  await change(INTERNET, { isActive: false });
  expect(await money()).toEqual({ safeToSpend: 21410, setAside: 3000 });
  await change(INTERNET, { isActive: true });
  expect(await money()).toEqual({ safeToSpend: 20230, setAside: 4180 });
  expect(await nextDue(INTERNET)).toBe("2025-11-15");
});
