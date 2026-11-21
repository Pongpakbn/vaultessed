import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const owner = "11111111-1111-4111-8111-111111111111", other = "22222222-2222-4222-8222-222222222222";
let db: PGlite;
const migration = (file: string) => readFileSync(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8");
const as = (user: string) => db.exec(`select set_config('request.jwt.claim.sub','${user}',false)`);

beforeAll(async () => {
  db = new PGlite();
  // Only what 033 and 037 touch: auth, the ledgers 033 references, then the two migrations.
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
  for (const file of ["031_statement_provenance.sql", "032_finance_workflows.sql", "033_transaction_analysis.sql", "034_bulk_categories.sql", "035_installment_plans.sql", "036_installment_statement_reconciliation.sql", "037_savings_goals_account_balances.sql"]) {
    await db.exec(migration(file));
  }
  // Re-running is safe (the doc tells users they may).
  await db.exec(migration("037_savings_goals_account_balances.sql"));
}, 30000);
beforeEach(async () => {
  await db.exec(`reset role;truncate savings_goals,financial_accounts cascade;set role authenticated;`);
  await as(owner);
});
afterAll(async () => { await db?.close(); });

describe("037 opening balances", () => {
  it("stores a balance with its date, allows negatives, and rejects half-set or out-of-range values", async () => {
    const { rows } = await db.query<{ id: string }>("insert into financial_accounts(user_id,name) values($1,'บัตรเครดิต') returning id", [owner]);
    await db.query("update financial_accounts set opening_balance=-1250.50,opening_balance_date='2026-11-01' where id=$1", [rows[0].id]);
    expect((await db.query<{ opening_balance: string }>("select opening_balance from financial_accounts")).rows[0].opening_balance).toBe("-1250.50");
    await expect(db.query("update financial_accounts set opening_balance=10,opening_balance_date=null where id=$1", [rows[0].id])).rejects.toThrow();
    await expect(db.query("update financial_accounts set opening_balance=20000000 where id=$1", [rows[0].id])).rejects.toThrow();
  });
});

describe("037 savings goals", () => {
  it("lets the owner create, update and delete a goal and keeps it from other users", async () => {
    const { rows } = await db.query<{ id: string; updated_at: string }>("insert into savings_goals(user_id,name,target_amount,target_date) values($1,'เที่ยวญี่ปุ่น',50000,'2027-04-01') returning id,updated_at", [owner]);
    await db.query("update savings_goals set saved_amount=12000 where id=$1", [rows[0].id]);
    const after = (await db.query<{ saved_amount: string; updated_at: string }>("select saved_amount,updated_at from savings_goals")).rows[0];
    expect(after.saved_amount).toBe("12000.00");
    expect(new Date(after.updated_at).getTime()).toBeGreaterThanOrEqual(new Date(rows[0].updated_at).getTime());

    await as(other);
    expect((await db.query("select * from savings_goals")).rows).toHaveLength(0);
    await expect(db.query("insert into savings_goals(user_id,name,target_amount) values($1,'แอบใส่',1)", [owner])).rejects.toThrow();
    expect((await db.query("update savings_goals set saved_amount=0 returning id")).rows).toHaveLength(0);

    await as(owner);
    await db.query("delete from savings_goals where id=$1", [rows[0].id]);
    expect((await db.query("select * from savings_goals")).rows).toHaveLength(0);
  });

  it("rejects invalid goals and duplicate names per user", async () => {
    await expect(db.query("insert into savings_goals(user_id,name,target_amount) values($1,' ',100)", [owner])).rejects.toThrow();
    await expect(db.query("insert into savings_goals(user_id,name,target_amount) values($1,'ศูนย์',0)", [owner])).rejects.toThrow();
    await expect(db.query("insert into savings_goals(user_id,name,target_amount,saved_amount) values($1,'ติดลบ',100,-1)", [owner])).rejects.toThrow();
    await db.query("insert into savings_goals(user_id,name,target_amount) values($1,'เงินสำรอง',30000)", [owner]);
    await expect(db.query("insert into savings_goals(user_id,name,target_amount) values($1,' เงินสำรอง ',1)", [owner])).rejects.toThrow();
  });

  it("is invisible to anon", async () => {
    await db.exec("reset role;set role anon;");
    await expect(db.query("select * from savings_goals")).rejects.toThrow();
  });
});
