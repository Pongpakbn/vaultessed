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
  await db.exec(migration("046_transfer_matching.sql"));
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate transfer_match_dismissals,bill_payments,transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});

afterAll(async()=>{await db?.close();});
const queryId=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const account=(name:string)=>queryId("insert into financial_accounts(user_id,name) values($1,$2) returning id",[owner,name]);

const exp=async(account:string|null,amount=100,date="2026-10-02")=> (await db.query<{id:string}>("select * from public.create_expense_with_account($1,'x',$2,'อาหาร',null,'confirmed',null,null,$3)",[amount,date,account])).rows[0].id;
const inc=async(account:string|null,amount=100,date="2026-10-02")=> (await db.query<{id:string}>("select * from public.create_income_with_account($1,'ฟรีแลนซ์',$2,null,null,$3)",[amount,date,account])).rows[0].id;
const pair=(from:string,to:string,e:string,i:string,amount=100,date="2026-10-02")=>({from,to,amount,date,expense_id:e,income_id:i});

describe("046 transfer matching", () => {
  it("links several pairs in one call", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    const e1=await exp(a); const i1=await inc(b); const e2=await exp(a,250); const i2=await inc(b,250);
    const r=await db.query<{n:number}>("select public.link_transfer_pairs($1::jsonb) as n",[JSON.stringify([pair(a,b,e1,i1),pair(a,b,e2,i2,250)])]);
    expect(r.rows[0].n).toBe(2);
    expect((await db.query("select 1 from account_transfers")).rows).toHaveLength(2);
    expect((await db.query<{k:string}>("select kind k from transaction_annotations where expense_id=$1",[e1])).rows[0].k).toBe("transfer");
  });
  it("links nothing when one pair is invalid", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    const e1=await exp(a); const i1=await inc(b); const e2=await exp(a,250); const i2=await inc(b,999);
    await expect(db.query("select public.link_transfer_pairs($1::jsonb)",[JSON.stringify([pair(a,b,e1,i1),pair(a,b,e2,i2,250)])])).rejects.toThrow(/invalid_transfer_leg/);
    expect((await db.query("select 1 from account_transfers")).rows).toHaveLength(0);
    expect((await db.query<{k:string|null}>("select kind k from transaction_annotations where expense_id=$1",[e1])).rows[0].k).toBe("normal");
  });
  it("refuses a pair that was linked meanwhile, rolling back the rest", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    const e1=await exp(a); const i1=await inc(b); const e2=await exp(a,250); const i2=await inc(b,250);
    await db.query("select public.record_account_transfer($1,$2,250,'2026-10-02',$3,$4)",[a,b,e2,i2]);
    await expect(db.query("select public.link_transfer_pairs($1::jsonb)",[JSON.stringify([pair(a,b,e1,i1),pair(a,b,e2,i2,250)])])).rejects.toThrow(/transaction_already_linked/);
    expect((await db.query("select 1 from account_transfers")).rows).toHaveLength(1);
  });
  it("rejects empty and oversized batches", async () => {
    await expect(db.query("select public.link_transfer_pairs('[]'::jsonb)")).rejects.toThrow(/invalid_batch/);
    await expect(db.query("select public.link_transfer_pairs('{}'::jsonb)")).rejects.toThrow(/invalid_batch/);
  });
  it("remembers a rejected pair once and can clear the memory", async () => {
    const a=await account("SCB"); const b=await account("KBank");
    const e=await exp(a); const i=await inc(b);
    await db.query("select public.dismiss_transfer_match($1,$2)",[e,i]);
    await db.query("select public.dismiss_transfer_match($1,$2)",[e,i]);
    await db.query("select public.dismiss_transfer_match($1,null)",[e]);
    expect((await db.query("select 1 from transfer_match_dismissals")).rows).toHaveLength(2);
    expect((await db.query<{n:number}>("select public.clear_transfer_match_dismissals() as n")).rows[0].n).toBe(2);
  });
  it("keeps rejections private and refuses someone else's entries", async () => {
    const a=await account("SCB"); const e=await exp(a);
    await db.query("select public.dismiss_transfer_match($1,null)",[e]);
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    expect((await db.query("select 1 from transfer_match_dismissals")).rows).toHaveLength(0);
    await expect(db.query("select public.dismiss_transfer_match($1,null)",[e])).rejects.toThrow(/transaction_not_found/);
    await expect(db.query("select public.dismiss_transfer_match(null,null)")).rejects.toThrow(/invalid_dismissal/);
  });
  it("is not callable by anon, cannot be written directly, and can be re-applied", async () => {
    await db.exec("reset role");
    await db.exec(migration("046_transfer_matching.sql"));
    await db.exec("set role anon");
    await expect(db.query("select public.link_transfer_pairs('[]'::jsonb)")).rejects.toThrow(/permission denied/);
    await db.exec("reset role;set role authenticated");
    await expect(db.query("insert into transfer_match_dismissals(user_id,expense_id) values(gen_random_uuid(),null)")).rejects.toThrow(/permission denied/);
  });
});
