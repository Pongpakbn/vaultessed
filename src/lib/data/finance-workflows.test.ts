import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const billId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const due = "2026-10-01";
let db: PGlite;
const sql = (name: string) => readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), "utf8");

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${owner}'),('${other}');
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table recurring_bills(id uuid primary key,user_id uuid,name text,amount numeric,category text,is_active boolean default true,last_paid_due_date date,created_at timestamptz default now());
    create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid,amount numeric,merchant_name text,expense_date date,category text,source text,status text,note text,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
    create table incomes(id uuid primary key default gen_random_uuid(),user_id uuid,amount numeric,income_date date,source text,note text,updated_at timestamptz default now());
    create table budgets(id uuid primary key default gen_random_uuid(),user_id uuid,category text,month_start date,amount numeric,unique(user_id,category,month_start));
    alter table expenses enable row level security; alter table incomes enable row level security; alter table recurring_bills enable row level security; alter table budgets enable row level security;
    create policy own on expenses to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on incomes to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on recurring_bills to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on budgets to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    grant select,insert,update,delete on expenses,incomes,recurring_bills,budgets to authenticated;
  `);
  await db.exec(sql("031_statement_provenance.sql"));
  await db.exec(sql("032_finance_workflows.sql"));
}, 20000);
beforeEach(async () => {
  await db.exec(`reset role; truncate bill_payments,expenses,incomes,recurring_bills,budgets cascade;
    insert into recurring_bills(id,user_id,name,amount,category) values('${billId}','${owner}','Electricity',1200,'บิล');
    set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false);`);
});
afterAll(async () => { await db?.close(); });

describe("finance workflow SQL", () => {
  it("records the actual amount/date atomically and rejects a second payment of that occurrence", async () => {
    const { rows } = await db.query<{ amount: string; expense_date: Date }>("select * from record_bill_payment($1,$2,1350,'2026-09-30',null)", [billId, due]);
    expect(Number(rows[0].amount)).toBe(1350);
    expect(rows[0].expense_date.toISOString().slice(0, 10)).toBe("2026-09-30");
    await expect(db.query("select * from record_bill_payment($1,$2,1350,'2026-09-30',null)", [billId, due])).rejects.toThrow("already_paid");
    expect(Number((await db.query<{ count: number }>("select count(*) from expenses")).rows[0].count)).toBe(1);
    expect(Number((await db.query<{ count: number }>("select count(*) from bill_payments")).rows[0].count)).toBe(1);
  });

  it("links a statement expense without modifying the original or creating another expense", async () => {
    const origin = { version: 1, bank: "SCB", fingerprint: "a".repeat(64), row_key: "1:5", page: 1, date: "2026-09-30", amount: 1350, direction: "expense", description: "Electricity", balance: 5000, raw_text: "30/09/2026 Electricity 1350.00 5000.00" };
    const { rows } = await db.query<{ id: string }>("insert into expenses(user_id,amount,expense_date,source,status,statement_origin) values($1,1350,'2026-09-30','import_scb','confirmed',$2) returning id", [owner, JSON.stringify(origin)]);
    const id = rows[0].id;
    const before = (await db.query("select * from expenses where id=$1", [id])).rows[0];
    await db.query("select * from record_bill_payment($1,$2,null,null,$3)", [billId, due, id]);
    expect((await db.query("select * from expenses where id=$1", [id])).rows[0]).toEqual(before);
    expect(Number((await db.query<{ count: number }>("select count(*) from expenses")).rows[0].count)).toBe(1);
    await db.query("insert into recurring_bills(id,user_id,name,amount,category) values(gen_random_uuid(),$1,'Other',100,'บิล')", [owner]);
    const second = (await db.query<{ id: string }>("select id from recurring_bills where id<>$1", [billId])).rows[0].id;
    await expect(db.query("select * from record_bill_payment($1,$2,null,null,$3)", [second, due, id])).rejects.toThrow("expense_already_linked");
  });

  it("checks ownership and disallows direct ledger writes", async () => {
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false);`);
    await expect(db.query("select * from record_bill_payment($1,$2,100,'2026-09-30',null)", [billId, due])).rejects.toThrow("bill_not_found");
    await expect(db.exec("insert into bill_payments(user_id,bill_id,expense_id,due_date) values(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),current_date)")).rejects.toThrow(/permission denied/);
  });

  it("rolls back invalid amounts/dates and restores unpaid status when the payment expense is removed", async () => {
    for (const [amount, date] of [[-1, "2026-09-30"], [100.001, "2026-09-30"], [100, "2099-01-01"]]) {
      await expect(db.query("select * from record_bill_payment($1,$2,$3,$4,null)", [billId, due, amount, date])).rejects.toThrow("invalid_payment");
    }
    expect(Number((await db.query<{ count: number }>("select count(*) from expenses")).rows[0].count)).toBe(0);
    const result = await db.query<{ id: string }>("select * from record_bill_payment($1,$2,100,'2026-09-30',null)", [billId, due]);
    await db.query("delete from expenses where id=$1", [result.rows[0].id]);
    expect((await db.query<{ last_paid_due_date: string | null }>("select last_paid_due_date from recurring_bills where id=$1", [billId])).rows[0].last_paid_due_date).toBeNull();
  });

  it("copies only the owner's missing budget categories, preserves existing amounts, and is repeat-safe", async () => {
    await db.query("insert into budgets(user_id,category,month_start,amount) values($1,'อาหาร','2026-09-01',1000),($1,'เดินทาง','2026-09-01',500),($1,'อาหาร','2026-10-01',2000)", [owner]);
    await db.exec(`reset role; insert into budgets(user_id,category,month_start,amount) values('${other}','ช้อปปิ้ง','2026-09-01',999); set role authenticated;`);
    const copy = () => db.query<{ copied: number }>("select copy_previous_month_budgets('2026-10-01') as copied");
    expect((await copy()).rows[0].copied).toBe(1);
    expect((await copy()).rows[0].copied).toBe(0);
    const rows = (await db.query<{ category: string; amount: string }>("select category,amount from budgets where month_start='2026-10-01' order by amount")).rows;
    expect(rows.map(r => [r.category, Number(r.amount)])).toEqual([["เดินทาง", 500], ["อาหาร", 2000]]);
    await db.exec("reset role");
    await db.exec(sql("032_finance_workflows.sql"));
  });

  it("cancelling a recorded payment makes the bill unpaid and allows relinking after reconfirmation", async () => {
    const result = await db.query<{ id: string }>("select * from record_bill_payment($1,$2,100,'2026-09-30',null)", [billId, due]);
    const id = result.rows[0].id;
    await db.query("update expenses set status='cancelled' where id=$1", [id]);
    expect((await db.query<{ last_paid_due_date: string | null }>("select last_paid_due_date from recurring_bills where id=$1", [billId])).rows[0].last_paid_due_date).toBeNull();
    await db.query("update expenses set status='confirmed' where id=$1", [id]);
    await db.query("select * from record_bill_payment($1,$2,null,null,$3)", [billId, due, id]);
    expect(Number((await db.query<{ count: number }>("select count(*) from expenses")).rows[0].count)).toBe(1);
  });
});
