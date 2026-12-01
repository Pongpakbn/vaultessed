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
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});

afterAll(async()=>{await db?.close();});
const queryId=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const account=(name:string)=>queryId("insert into financial_accounts(user_id,name) values($1,$2) returning id",[owner,name]);
const remove=async(id:string)=> (await db.query<{r:string}>("select public.remove_financial_account($1) as r",[id])).rows[0].r;

describe("041 account details and removal", () => {
  it("deletes an account nothing points at", async () => {
    const id=await account("Unused");
    expect(await remove(id)).toBe("deleted");
    expect((await db.query("select 1 from financial_accounts where id=$1",[id])).rows).toHaveLength(0);
  });
  it("archives an account that has transfers, keeping the transfer", async () => {
    const [a,b]=[await account("SCB"),await account("Cash")];
    await db.query("select public.record_account_transfer($1,$2,100,'2026-10-01',null,null)",[a,b]);
    expect(await remove(a)).toBe("archived");
    expect((await db.query<{archived:boolean}>("select archived_at is not null as archived from financial_accounts where id=$1",[a])).rows[0].archived).toBe(true);
    expect((await db.query("select 1 from account_transfers")).rows).toHaveLength(1);
  });
  it("cannot remove another user's account", async () => {
    const id=await account("Mine");
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(remove(id)).rejects.toThrow(/account_not_found/);
  });
  it("keeps only 4 digits and known kinds", async () => {
    const id=await account("SCB");
    await db.query("update financial_accounts set kind='bank',institution='SCB',number_last4='1234' where id=$1",[id]);
    await expect(db.query("update financial_accounts set number_last4='123-4567' where id=$1",[id])).rejects.toThrow();
    await expect(db.query("update financial_accounts set kind='crypto' where id=$1",[id])).rejects.toThrow();
  });
  it("is not callable by anon", async () => {
    await db.exec("reset role;set role anon");
    await expect(db.query("select public.remove_financial_account(gen_random_uuid())")).rejects.toThrow(/permission denied/);
  });
});
