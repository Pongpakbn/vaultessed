import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";

import type { AuthUser } from "@pongpakbn/auth";

import { AppError } from "../../../domain/errors";
import { createApp, type AppDeps } from "../../app";
import type { Db } from "../../db/client";
import * as schema from "../../db/schema";
import { createScope } from "../../db/user-scope";
import { createAccountsService } from "../../services/accounts.service";
import { createBillsService } from "../../services/bills.service";
import { createSettingsService } from "../../services/settings.service";
import { createGoalsService } from "../../services/goals.service";
import { createTransactionsService } from "../../services/transactions.service";

export const ALICE = "11111111-1111-4111-8111-111111111111";
export const BOB = "22222222-2222-4222-8222-222222222222";

const migration = (file: string) => readFileSync(new URL(`../../../../supabase/migrations/${file}`, import.meta.url), "utf8");

// Supabase pieces the migrations lean on (roles, auth.uid) plus the pre-migration tables; then the real migration files.
const BASE = `
create role authenticated; create role anon; create role service_role; create schema auth;
create table auth.users(id uuid primary key); insert into auth.users values('${ALICE}'),('${BOB}');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create table recurring_bills(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,name text not null,amount numeric check (amount>0),category text default 'อื่น ๆ',frequency text not null default 'monthly',due_day int not null default 1,due_month int,is_active boolean default true,last_paid_due_date date,created_at timestamptz default now(),updated_at timestamptz default now());
create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric check (amount>0),merchant_name text,expense_date date,category text default 'อื่น ๆ',source text default 'web',status text default 'confirmed',note text,payment_method text,ai_confidence numeric,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
create table incomes(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric check (amount>0),income_date date,income_type text default 'อื่น ๆ',source text default 'web',note text,created_at timestamptz default now(),updated_at timestamptz default now());
create table budgets(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,category text,month_start date,amount numeric,unique(user_id,category,month_start));
create table financial_settings(id uuid default gen_random_uuid(),user_id uuid primary key references auth.users(id) on delete cascade,balance_as_of timestamptz,current_balance numeric,safety_buffer numeric not null default 0,planned_savings numeric not null default 0,income_day int,next_income_date date,next_income_amount numeric,created_at timestamptz default now(),updated_at timestamptz default now());
create table profiles(id uuid primary key references auth.users(id) on delete cascade,display_name text not null default 'ผู้ใช้' check (char_length(display_name) between 1 and 100),username text,created_at timestamptz default now(),updated_at timestamptz default now());
alter table expenses enable row level security;alter table incomes enable row level security;alter table recurring_bills enable row level security;alter table budgets enable row level security;alter table financial_settings enable row level security;alter table profiles enable row level security;
create policy own on expenses to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own on incomes to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own on recurring_bills to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own on budgets to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own on profiles to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own on financial_settings to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update,delete on expenses,incomes,recurring_bills,budgets,financial_settings,profiles to authenticated;`;

export type TestDb = { pg: PGlite; db: Db; app: ReturnType<typeof createApp>; reset: () => Promise<void> };

/** An in-memory Postgres with the app's real migrations, and the API running on top of it. `migrations` extends the default set. */
export async function createTestDb(extra: string[] = []): Promise<TestDb> {
  const pg = new PGlite();
  await pg.exec(BASE);
  for (const file of ["031_statement_provenance.sql", "032_finance_workflows.sql", "033_transaction_analysis.sql", "034_bulk_categories.sql", "035_installment_plans.sql", "036_installment_statement_reconciliation.sql", "037_savings_goals_account_balances.sql"]) await pg.exec(migration(file));
  // 038 adds this wrapper; the rest of 038 rewrites tables these tests do not create.
  await pg.exec("create or replace function public.current_user_id() returns uuid language sql stable as $$ select auth.uid() $$;grant execute on function public.current_user_id() to anon,authenticated;");
  for (const file of ["041_account_details.sql", "042_default_account.sql", "043_create_with_account.sql", "044_bulk_account.sql", "045_balance_source.sql", "046_transfer_matching.sql", "047_bills_cards_accounts.sql", "048_statement_banks.sql", "049_promote_default_account.sql", "050_category_rule_merchant_key.sql", "053_bill_paid_periods.sql", "054_restore_planned_installment_amount.sql", ...extra]) await pg.exec(migration(file));
  const db = drizzle({ client: pg, schema }) as unknown as Db;
  const scope = createScope(db);
  const deps: AppDeps = {
    // Test sign-in: the user id travels in a header. Production verifies the Workspace session cookie instead.
    verifyAuth: async (headers) => {
      const id = headers.get("x-test-user");
      if (!id) throw AppError.unauthorized();
      // Optional extra account fields (email, displayName) for the tests that need them.
      const extra = headers.get("x-test-account");
      return { ...(extra ? JSON.parse(extra) : {}), id } as AuthUser;
    },
    goals: createGoalsService(scope),
    transactions: createTransactionsService(scope),
    accounts: createAccountsService(scope),
    bills: createBillsService(scope),
    settings: createSettingsService(scope),
    docs: false,
  };
  return {
    pg, db, app: createApp(deps),
    reset: async () => { await pg.exec("reset role; truncate bill_payments, transaction_annotations, account_transfers, financial_accounts, expenses, incomes, recurring_bills, budgets, financial_settings cascade"); },
  };
}

/** Calls the API as `user` (null = signed out). */
export const caller = (t: TestDb) => (user: string | null, method: string, path: string, body?: unknown, account?: Record<string, unknown>) =>
  t.app.request(`/api/v1${path}`, {
    method,
    headers: { ...(user ? { "x-test-user": user } : {}), ...(account ? { "x-test-account": JSON.stringify(account) } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
