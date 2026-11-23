import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const owner = "11111111-1111-4111-8111-111111111111", other = "22222222-2222-4222-8222-222222222222";
const dir = new URL("../../../supabase/migrations/", import.meta.url);
const migration = (file: string) => readFileSync(new URL(file, dir), "utf8");
let db: PGlite;
const as = (user: string) => db.exec(`select set_config('request.jwt.claim.sub','${user}',false)`);
const leftovers = async () => ({
  policies: (await db.query<{ policyname: string }>(
    "select policyname from pg_policies where schemaname='public' and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')")).rows,
  functions: (await db.query<{ proname: string }>(
    "select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname<>'current_user_id' and p.prosrc like '%auth.uid()%'")).rows,
});

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
    create table auth.users(id uuid primary key);insert into auth.users values('${owner}'),('${other}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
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
  for (const file of ["031_statement_provenance.sql", "032_finance_workflows.sql", "033_transaction_analysis.sql", "034_bulk_categories.sql", "035_installment_plans.sql", "036_installment_statement_reconciliation.sql", "037_savings_goals_account_balances.sql"]) {
    await db.exec(migration(file));
  }
}, 30000);
afterAll(async () => { await db?.close(); });

describe("038 current_user_id", () => {
  it("starts with auth.uid() in the earlier migrations, so the rewrite has something to do", async () => {
    const before = await leftovers();
    expect(before.policies.length).toBeGreaterThan(0);
    expect(before.functions.length).toBeGreaterThan(0);
  });

  it("rewrites every policy and function in the catalog, and is safe to run twice", async () => {
    await db.exec(migration("038_current_user_id.sql"));
    await db.exec(migration("038_current_user_id.sql"));
    expect(await leftovers()).toEqual({ policies: [], functions: [] });
  });

  it("returns the caller and nothing when there is no caller", async () => {
    await db.exec("reset role;set role authenticated");
    await as(owner);
    expect((await db.query<{ id: string }>("select public.current_user_id() as id")).rows[0].id).toBe(owner);
    await db.exec("select set_config('request.jwt.claim.sub','',false)");
    expect((await db.query<{ id: string | null }>("select public.current_user_id() as id")).rows[0].id).toBeNull();
  });

  it("keeps rows private to their owner (select, insert, update)", async () => {
    await db.exec("reset role;set role authenticated");
    await as(owner);
    await db.query("insert into incomes(user_id,amount,income_date) values($1,100,'2026-11-01')", [owner]);
    await expect(db.query("insert into incomes(user_id,amount,income_date) values($1,1,'2026-11-01')", [other])).rejects.toThrow();
    await as(other);
    expect((await db.query("select 1 from incomes")).rows).toHaveLength(0);
    await db.query("update incomes set amount=999");
    await as(owner);
    expect((await db.query<{ amount: string }>("select amount from incomes")).rows).toEqual([{ amount: "100" }]);
  });

  it("keeps the rewritten functions working: owner saves, a stranger is refused, anonymous is rejected", async () => {
    await db.exec("reset role;set role authenticated");
    await as(owner);
    const { rows } = await db.query<{ id: string }>("insert into expenses(user_id,amount,expense_date) values($1,50,'2026-11-02') returning id", [owner]);
    const save = () => db.query("select public.save_transaction_analysis('expense',$1,'อาหาร',null,null)", [rows[0].id]);
    await save();
    expect((await db.query<{ analysis_category: string }>("select analysis_category from transaction_annotations")).rows).toEqual([{ analysis_category: 'อาหาร' }]);
    await as(other);
    await expect(save()).rejects.toThrow(/transaction_not_found|not_found/);
    await db.exec("select set_config('request.jwt.claim.sub','',false)");
    await expect(save()).rejects.toThrow(/not_authenticated/);
  });

  it("keeps function grants as they were (internal helpers stay closed, RPCs stay open)", async () => {
    const can = async (fn: string, role: string) => (await db.query<{ ok: boolean }>(`select has_function_privilege('${role}','${fn}','execute') as ok`)).rows[0].ok;
    expect(await can("public.owned_transaction(text,uuid)", "authenticated")).toBe(false);
    expect(await can("public.save_transaction_analysis(text,uuid,text,uuid,text)", "authenticated")).toBe(true);
    expect(await can("public.current_user_id()", "authenticated")).toBe(true);
    expect(await can("public.current_user_id()", "anon")).toBe(true);
  });

  it("leaves new migrations free of direct auth.uid() calls", () => {
    const direct = readdirSync(dir).filter((f) => f.endsWith(".sql") && Number(f.slice(0, 3)) > 38)
      .filter((f) => /auth\.uid\(\)/.test(migration(f).replace(/--.*$/gm, "")));
    expect(direct).toEqual([]);
  });
});
