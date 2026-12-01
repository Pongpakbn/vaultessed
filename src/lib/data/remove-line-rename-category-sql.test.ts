import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const owner = "11111111-1111-4111-8111-111111111111";
const dir = new URL("../../../supabase/migrations/", import.meta.url);
const migration = (file: string) => readFileSync(new URL(file, dir), "utf8");
const verification = (file: string) => readFileSync(new URL(`../verify/${file}`, dir), "utf8");
let db: PGlite;
let billId = "";
const as = (user: string) => db.exec(`select set_config('request.jwt.claim.sub','${user}',false)`);
async function rows<T>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows;
}

beforeAll(async () => {
  db = new PGlite();
  // The tables 031–038 build on, plus what the LINE migrations (009–018) left behind.
  await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
    create table auth.users(id uuid primary key);insert into auth.users values('${owner}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table profiles(id uuid primary key references auth.users(id),display_name text,line_user_id text,discord_user_id text);
    create unique index profiles_line_user_id_key on profiles(line_user_id) where line_user_id is not null;
    create table recurring_bills(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,name text,amount numeric,category text,is_active boolean default true,last_paid_due_date date,created_at timestamptz default now());
    create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,merchant_name text,expense_date date,category text default 'อื่น ๆ',source text default 'web',status text default 'confirmed',note text,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
    create table incomes(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,income_date date,income_type text default 'อื่น ๆ',source text default 'web',note text,created_at timestamptz default now(),updated_at timestamptz default now());
    create table budgets(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,category text,month_start date,amount numeric,unique(user_id,category,month_start));
    create table financial_settings(user_id uuid primary key references auth.users(id) on delete cascade,balance_as_of timestamptz,current_balance numeric);
    create table line_link_codes(id uuid primary key);create table line_link_attempts(id uuid primary key);create table webhook_event_log(id text primary key);
    create table notification_settings(user_id uuid primary key);create table notification_logs(id uuid primary key);
    alter table profiles enable row level security;alter table expenses enable row level security;alter table incomes enable row level security;alter table recurring_bills enable row level security;alter table budgets enable row level security;alter table financial_settings enable row level security;
    create policy own on expenses to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on incomes to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on recurring_bills to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on budgets to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on financial_settings to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    grant select,insert,update,delete on expenses,incomes,recurring_bills,budgets,financial_settings to authenticated;`);
  for (const file of ["031_statement_provenance.sql", "032_finance_workflows.sql", "033_transaction_analysis.sql", "034_bulk_categories.sql", "035_installment_plans.sql", "036_installment_statement_reconciliation.sql", "037_savings_goals_account_balances.sql", "038_current_user_id.sql"]) {
    await db.exec(migration(file));
  }
  await db.query("insert into profiles(id,line_user_id) values($1,'U123')", [owner]);
  billId = (await rows<{ id: string }>("insert into recurring_bills(user_id,name,amount,category) values($1,'ค่าไฟ',900,'บิล') returning id", [owner]))[0].id;
  await db.query(`insert into expenses(user_id,amount,expense_date,category,source) values
    ($1,120,'2026-11-01','อาหาร','line_text'),($1,90,'2026-11-02','บิล','line_receipt'),($1,50,'2026-11-03','บิล','web')`, [owner]);
  await db.query("insert into budgets(user_id,category,month_start,amount) values($1,'บิล','2026-11-01',2000)", [owner]);
  await db.query("insert into category_rules(user_id,direction,match_text,category) values($1,'expense','mea','บิล')", [owner]);
}, 30000);
afterAll(async () => { await db?.close(); });

describe("039 remove LINE", () => {
  it("relabels LINE rows as chat, drops the LINE tables and the account link, and is safe to run twice", async () => {
    await db.exec(migration("039_remove_line.sql"));
    await db.exec(migration("039_remove_line.sql"));
    expect((await rows<{ source: string }>("select source from expenses order by expense_date")).map(row => row.source)).toEqual(["chat_text", "chat_receipt", "web"]);
    await expect(db.query("insert into expenses(user_id,amount,expense_date,source) values($1,1,'2026-11-04','line_text')", [owner])).rejects.toThrow();
    const left = await rows<{ name: string | null }>(`select coalesce(to_regclass('public.line_link_codes')::text, to_regclass('public.line_link_attempts')::text,
      to_regclass('public.webhook_event_log')::text, to_regclass('public.notification_settings')::text, to_regclass('public.notification_logs')::text) as name`);
    expect(left[0].name).toBeNull();
    expect(await rows("select 1 from information_schema.columns where table_name='profiles' and column_name='line_user_id'")).toHaveLength(0);
  });

  it("no longer records a bill payment from the LINE source, but the web still pays bills", async () => {
    await expect(db.query("select public.record_bill_payment_for_user($1,$2,'2026-11-10','line_text')", [owner, billId])).rejects.toThrow(/invalid_payment/);
    await db.exec("reset role;set role authenticated");
    await as(owner);
    await db.query("select public.record_bill_payment($1,'2026-11-10')", [billId]);
    await db.exec("reset role");
    expect((await rows<{ d: string }>("select last_paid_due_date::text as d from recurring_bills"))[0].d).toBe("2026-11-10");
  });
});

describe("040 rename the บิล category", () => {
  it("renames stored values, rules and the function checks, and is safe to run twice", async () => {
    await db.exec(migration("040_rename_bill_category.sql"));
    await db.exec(migration("040_rename_bill_category.sql"));
    expect(await rows(`select 1 from expenses where category='บิล' union all select 1 from recurring_bills where category='บิล'
      union all select 1 from budgets where category='บิล' union all select 1 from category_rules where category='บิล'`)).toHaveLength(0);
    expect((await rows<{ category: string }>("select category from budgets"))[0].category).toBe("สาธารณูปโภค");
    await expect(db.query("insert into category_rules(user_id,direction,match_text,category) values($1,'expense','x','บิล')", [owner])).rejects.toThrow();
  });

  it("accepts the new name and refuses the old one when categorising", async () => {
    await db.exec("reset role;set role authenticated");
    await as(owner);
    const id = (await rows<{ id: string }>("select id from expenses where source='web' and amount=50"))[0].id;
    await db.query("select public.save_transaction_analysis('expense',$1,'สาธารณูปโภค',null,null)", [id]);
    await expect(db.query("select public.save_transaction_analysis('expense',$1,'บิล',null,null)", [id])).rejects.toThrow(/invalid_category/);
    await db.query("select public.bulk_categorize('expense',array[$1]::uuid[],'สาธารณูปโภค')", [id]);
    await expect(db.query("select public.bulk_categorize('expense',array[$1]::uuid[],'บิล')", [id])).rejects.toThrow(/invalid_batch/);
    await db.exec("reset role");
  });
});

describe("post-migration checks", () => {
  it.each(["039_remove_line.sql", "040_rename_bill_category.sql"])("supabase/verify/%s answers true in every column", async (file) => {
    const [row] = await rows<Record<string, boolean>>(verification(file));
    expect(Object.values(row).length).toBeGreaterThan(0);
    expect(row).toEqual(Object.fromEntries(Object.keys(row).map(key => [key, true])));
  });
});
