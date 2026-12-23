import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const owner="11111111-1111-4111-8111-111111111111", other="22222222-2222-4222-8222-222222222222";
let db:PGlite;
const migration=(file:string)=>readFileSync(new URL(`../../../supabase/migrations/${file}`,import.meta.url),"utf8");
beforeAll(async()=>{
  db=new PGlite();
  await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
    create table auth.users(id uuid primary key);insert into auth.users values('${owner}'),('${other}');
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table recurring_bills(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,name text,amount numeric,category text,is_active boolean default true,last_paid_due_date date,created_at timestamptz default now());
    create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,merchant_name text,expense_date date,category text default 'อื่น ๆ',source text default 'web',status text default 'confirmed',note text,payment_method text,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
    create table incomes(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,income_date date,income_type text default 'อื่น ๆ',source text default 'web',note text,created_at timestamptz default now(),updated_at timestamptz default now());
    create table budgets(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,category text,month_start date,amount numeric,unique(user_id,category,month_start));
    create table financial_settings(user_id uuid primary key references auth.users(id) on delete cascade,balance_as_of timestamptz,current_balance numeric);
    alter table expenses enable row level security;alter table incomes enable row level security;alter table recurring_bills enable row level security;alter table budgets enable row level security;alter table financial_settings enable row level security;
    create policy own on expenses to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on incomes to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on recurring_bills to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on budgets to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on financial_settings to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    grant select,insert,update,delete on expenses,incomes,recurring_bills,budgets,financial_settings to authenticated;`);
  await db.exec(migration("031_statement_provenance.sql"));
  await db.exec(migration("032_finance_workflows.sql"));
  await db.exec(migration("033_transaction_analysis.sql"));
  // 038 adds this wrapper; the rest of 038 rewrites tables this test does not create.
  await db.exec("create or replace function public.current_user_id() returns uuid language sql stable as $$ select auth.uid() $$;grant execute on function public.current_user_id() to anon,authenticated;");
  await db.exec(migration("041_account_details.sql"));
  await db.exec(migration("042_default_account.sql"));
  await db.exec(migration("043_create_with_account.sql"));
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate bill_payments,transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});

afterAll(async()=>{await db?.close();});
const queryId=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const account=(name:string)=>queryId("insert into financial_accounts(user_id,name) values($1,$2) returning id",[owner,name]);

const accountOf=async(table:"expenses"|"incomes",id:string)=> (await db.query<{account_id:string|null}>(`select account_id from transaction_annotations where ${table==="expenses"?"expense_id":"income_id"}=$1`,[id])).rows[0]?.account_id??null;
const newExpense=(account:string|null,status="confirmed")=>db.query<{id:string}>("select * from public.create_expense_with_account(120,'กาแฟ','2026-10-02','อาหาร','เงินสด',$1,null,null,$2)",[status,account]);

describe("043 create with account", () => {
  it("records an expense and tags it in one call", async () => {
    const a=await account("SCB");
    const id=(await newExpense(a)).rows[0].id;
    expect(await accountOf("expenses",id)).toBe(a);
    expect((await db.query<{source:string}>("select source from expenses where id=$1",[id])).rows[0].source).toBe("web");
  });
  it("records without an account when none is given", async () => {
    const id=(await newExpense(null)).rows[0].id;
    expect(await accountOf("expenses",id)).toBeNull();
  });
  it("leaves nothing behind for another user's or a hidden account", async () => {
    const mine=await account("Mine");
    const hidden=await account("Hidden");
    await db.query("update financial_accounts set is_default=false,archived_at=now() where id=$1",[hidden]);
    await expect(newExpense(hidden)).rejects.toThrow(/account_not_found/);
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(newExpense(mine)).rejects.toThrow(/account_not_found/);
    await db.exec("reset role");
    expect((await db.query("select 1 from expenses")).rows).toHaveLength(0);
  });
  it("still enforces the table's triggers and rejects a cancelled status", async () => {
    const a=await account("SCB");
    await expect(newExpense(a,"cancelled")).rejects.toThrow(/invalid_status/);
    await expect(db.query("select * from public.create_expense_with_account(5,'x','2026-10-02','อาหาร',null,'confirmed',null,'2026-10-09T12:00:00+07:00',$1)",[a])).rejects.toThrow();
  });
  it("records an income with its account", async () => {
    const a=await account("SCB");
    const id=(await db.query<{id:string}>("select * from public.create_income_with_account(500,'ฟรีแลนซ์','2026-10-02',null,null,$1)",[a])).rows[0].id;
    expect(await accountOf("incomes",id)).toBe(a);
  });
  it("pays a bill into an account, and leaves a linked expense's account alone", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    await db.exec(`reset role;insert into recurring_bills(id,user_id,name,amount,category) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','${owner}','Electricity',1200,'บิล'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','${owner}','Water',300,'บิล');set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false)`);
    const paid=(await db.query<{id:string}>("select * from public.record_bill_payment_with_account('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-10-01',1200,'2026-10-02',null,$1)",[a])).rows[0].id;
    expect(await accountOf("expenses",paid)).toBe(a);
    const existing=(await newExpense(b)).rows[0].id;
    await db.query("select * from public.record_bill_payment_with_account('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2026-10-01',null,null,$1,$2)",[existing,a]);
    expect(await accountOf("expenses",existing)).toBe(b);
  });
  it("is not callable by anon and can be re-applied", async () => {
    await db.exec("reset role");
    await db.exec(migration("043_create_with_account.sql"));
    await db.exec("set role anon");
    await expect(db.query("select * from public.create_income_with_account(1,'x','2026-10-02',null,null,null)")).rejects.toThrow(/permission denied/);
  });
});
