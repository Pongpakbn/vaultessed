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
  await db.exec(migration("044_bulk_account.sql"));
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate bill_payments,transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});

afterAll(async()=>{await db?.close();});
const queryId=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const account=(name:string)=>queryId("insert into financial_accounts(user_id,name) values($1,$2) returning id",[owner,name]);

const exp=async(account:string|null=null)=> (await db.query<{id:string}>("select * from public.create_expense_with_account(100,'x','2026-10-02','อาหาร',null,'confirmed',null,null,$1)",[account])).rows[0].id;
const inc=async()=> (await db.query<{id:string}>("select * from public.create_income_with_account(100,'ฟรีแลนซ์','2026-10-02',null,null,null)")).rows[0].id;
const acct=async(table:"expenses"|"incomes",id:string)=> (await db.query<{account_id:string|null}>(`select account_id from transaction_annotations where ${table==="expenses"?"expense_id":"income_id"}=$1`,[id])).rows[0]?.account_id??null;

describe("044 bulk account", () => {
  it("sets the account on many entries and keeps category and checkpoint", async () => {
    const a=await account("SCB"); const e1=await exp(); const e2=await exp();
    await db.query("select public.save_transaction_analysis('expense',$1,'อาหาร',null,null)",[e1]);
    expect((await db.query<{n:number}>("select public.bulk_set_account('expense',$1::uuid[],$2) as n",[[e1,e2],a])).rows[0].n).toBe(2);
    expect(await acct("expenses",e1)).toBe(a); expect(await acct("expenses",e2)).toBe(a);
    expect((await db.query<{c:string}>("select analysis_category c from transaction_annotations where expense_id=$1",[e1])).rows[0].c).toBe("อาหาร");
  });
  it("clears the account when given null", async () => {
    const a=await account("SCB"); const e=await exp(a);
    await db.query("select public.bulk_set_account('expense',$1::uuid[],null)",[[e]]);
    expect(await acct("expenses",e)).toBeNull();
  });
  it("works for incomes", async () => {
    const a=await account("SCB"); const i=await inc();
    await db.query("select public.bulk_set_account('income',$1::uuid[],$2)",[[i],a]);
    expect(await acct("incomes",i)).toBe(a);
  });
  it("aborts the whole batch when one entry is a transfer leg", async () => {
    const a=await account("SCB"); const b=await account("KBank"); const e1=await exp(a); const e2=await exp();
    await db.query("select public.record_account_transfer($1,$2,100,'2026-10-02',$3,null)",[a,b,e1]);
    await expect(db.query("select public.bulk_set_account('expense',$1::uuid[],$2)",[[e2,e1],b])).rejects.toThrow(/batch_linked_or_cancelled/);
    expect(await acct("expenses",e2)).toBeNull();
  });
  it("rejects bad batches, foreign, hidden and foreign-owned rows", async () => {
    const a=await account("SCB"); const e=await exp();
    await expect(db.query("select public.bulk_set_account('expense',$1::uuid[],$2)",[[],a])).rejects.toThrow(/invalid_batch/);
    await expect(db.query("select public.bulk_set_account('expense',$1::uuid[],$2)",[Array.from({length:501},()=>e),a])).rejects.toThrow(/invalid_batch/);
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(db.query("select public.bulk_set_account('expense',$1::uuid[],$2)",[[e],a])).rejects.toThrow(/account_not_found/);
  });
  it("fills an account only where none is set", async () => {
    const a=await account("SCB"); const b=await account("KBank"); const free=await exp(); const taken=await exp(a);
    expect((await db.query<{r:boolean}>("select public.assign_account_if_missing('expense',$1,$2) as r",[free,b])).rows[0].r).toBe(true);
    expect((await db.query<{r:boolean}>("select public.assign_account_if_missing('expense',$1,$2) as r",[taken,b])).rows[0].r).toBe(false);
    expect(await acct("expenses",free)).toBe(b); expect(await acct("expenses",taken)).toBe(a);
  });
  it("keeps a category a rule already applied when filling in the account", async () => {
    const a=await account("SCB"); const e=await exp();
    await db.exec("reset role");
    await db.query("insert into transaction_annotations(user_id,expense_id,analysis_category) values($1,$2,'อาหาร') on conflict(expense_id) do update set analysis_category='อาหาร'",[owner,e]);
    await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false)`);
    await db.query("select public.assign_account_if_missing('expense',$1,$2)",[e,a]);
    const row=(await db.query<{c:string;a:string}>("select analysis_category c,account_id a from transaction_annotations where expense_id=$1",[e])).rows[0];
    expect(row).toEqual({c:"อาหาร",a});
  });
  it("is not callable by anon and can be re-applied", async () => {
    await db.exec("reset role");
    await db.exec(migration("044_bulk_account.sql"));
    await db.exec("set role anon");
    await expect(db.query("select public.bulk_set_account('expense',$1::uuid[],null)",[[owner]])).rejects.toThrow(/permission denied/);
  });
});
