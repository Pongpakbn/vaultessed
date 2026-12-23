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
    create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,merchant_name text,expense_date date,category text default 'อื่น ๆ',source text default 'web',status text default 'confirmed',note text,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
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
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});

afterAll(async()=>{await db?.close();});
const queryId=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const account=(name:string)=>queryId("insert into financial_accounts(user_id,name) values($1,$2) returning id",[owner,name]);
const remove=async(id:string)=> (await db.query<{r:string}>("select public.remove_financial_account($1) as r",[id])).rows[0].r;

const defaults=async()=> (await db.query<{name:string}>("select name from financial_accounts where is_default order by name")).rows.map(r=>r.name);

describe("042 default account", () => {
  it("makes the first account the default and not the second", async () => {
    await account("SCB"); await account("KBank");
    expect(await defaults()).toEqual(["SCB"]);
  });
  it("moves the default in one call, never two at once", async () => {
    await account("SCB"); const k=await account("KBank");
    await db.query("select public.set_default_account($1)",[k]);
    expect(await defaults()).toEqual(["KBank"]);
  });
  it("refuses two defaults and an archived default at the table level", async () => {
    await account("SCB"); const k=await account("KBank");
    await expect(db.query("update financial_accounts set is_default=true where id=$1",[k])).rejects.toThrow();
    await db.query("update financial_accounts set is_default=false where is_default");
    await db.query("update financial_accounts set is_default=true where id=$1",[k]);
    await expect(db.query("update financial_accounts set archived_at=now() where id=$1",[k])).rejects.toThrow();
  });
  it("clears the default when the account is archived, and picks no replacement", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    await db.query("select public.record_account_transfer($1,$2,100,'2026-10-01',null,null)",[a,b]);
    expect(await remove(a)).toBe("archived");
    expect(await defaults()).toEqual([]);
  });
  it("lets a new account become the default again once none is left", async () => {
    const a=await account("SCB");
    expect(await remove(a)).toBe("deleted");
    await account("KBank");
    expect(await defaults()).toEqual(["KBank"]);
  });
  it("does not default a hidden account on restore", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    await db.query("select public.record_account_transfer($1,$2,100,'2026-10-01',null,null)",[a,b]);
    await remove(a);
    await db.query("update financial_accounts set archived_at=null where id=$1",[a]);
    expect(await defaults()).toEqual([]);
  });
  it("cannot default a hidden or someone else's account", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    await db.query("select public.record_account_transfer($1,$2,100,'2026-10-01',null,null)",[a,b]);
    await remove(b);
    await expect(db.query("select public.set_default_account($1)",[b])).rejects.toThrow(/account_not_found/);
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(db.query("select public.set_default_account($1)",[a])).rejects.toThrow(/account_not_found/);
  });
  it("clears the default on request", async () => {
    await account("SCB");
    await db.query("select public.clear_default_account()");
    expect(await defaults()).toEqual([]);
  });
  it("is not callable by anon and can be re-applied", async () => {
    await db.exec("reset role");
    await db.exec(migration("042_default_account.sql"));
    await db.exec("set role anon");
    await expect(db.query("select public.set_default_account(gen_random_uuid())")).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.clear_default_account()")).rejects.toThrow(/permission denied/);
  });
});
