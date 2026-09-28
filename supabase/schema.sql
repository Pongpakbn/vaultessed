-- ============================================================
-- Personal Finance Dashboard — Supabase schema
--
-- How to apply: Supabase Dashboard → SQL Editor → paste → Run
-- (or `supabase db push` with the CLI). Idempotent — safe to re-run.
--
-- Demo-stage access model: there is no login yet, so RLS policies
-- below allow the anon key to read/write rows belonging to the single
-- demo user ('user-001'). When authentication is added, replace the
-- `user_id = 'user-001'` checks with `auth.uid() = user_id`.
-- ============================================================

-- ---------- Enums ----------
do $$ begin
  create type public.expense_status as enum ('pending', 'confirmed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_source as enum ('web', 'discord_text', 'discord_receipt');
exception when duplicate_object then null; end $$;

-- ---------- Profiles ----------
create table if not exists public.profiles (
  id               text primary key,
  display_name     text not null,
  currency         text not null default 'THB',
  starting_balance numeric(12,2) not null default 30000
);
-- For databases created before this column existed.
alter table public.profiles
  add column if not exists starting_balance numeric(12,2) not null default 30000;

-- ---------- Expenses ----------
create table if not exists public.expenses (
  id             text primary key default gen_random_uuid()::text,
  user_id        text not null default 'user-001',
  amount         numeric(12,2) not null check (amount > 0),
  merchant_name  text,
  expense_date   date not null,
  category       text not null,
  payment_method text,
  source         public.expense_source not null default 'web',
  status         public.expense_status not null default 'pending',
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists expenses_user_date_idx
  on public.expenses (user_id, expense_date desc);

-- ---------- Incomes ----------
create table if not exists public.incomes (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null default 'user-001',
  amount      numeric(12,2) not null check (amount > 0),
  income_date date not null,
  income_type text not null,
  source      text not null,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists incomes_user_date_idx
  on public.incomes (user_id, income_date desc);

-- ---------- Recurring bills ----------
create table if not exists public.recurring_bills (
  id        text primary key default gen_random_uuid()::text,
  user_id   text not null default 'user-001',
  name      text not null,
  amount    numeric(12,2) not null check (amount > 0),
  due_day   integer not null check (due_day between 1 and 31),
  category  text not null,
  is_active boolean not null default true
);
create index if not exists recurring_bills_user_idx
  on public.recurring_bills (user_id);

-- ---------- Budgets ----------
create table if not exists public.budgets (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null default 'user-001',
  category    text not null,
  month_start date not null,
  amount      numeric(12,2) not null check (amount > 0),
  unique (user_id, category, month_start)
);
create index if not exists budgets_user_month_idx
  on public.budgets (user_id, month_start desc);

-- ============================================================
-- Row Level Security — demo policies (see note at the top).
-- ============================================================
alter table public.profiles       enable row level security;
alter table public.expenses       enable row level security;
alter table public.incomes        enable row level security;
alter table public.recurring_bills enable row level security;
alter table public.budgets        enable row level security;

-- profiles
drop policy if exists profiles_demo_all on public.profiles;
create policy profiles_demo_all on public.profiles
  for all using (id = 'user-001') with check (id = 'user-001');

-- expenses
drop policy if exists expenses_demo_all on public.expenses;
create policy expenses_demo_all on public.expenses
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- incomes
drop policy if exists incomes_demo_all on public.incomes;
create policy incomes_demo_all on public.incomes
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- recurring_bills
drop policy if exists recurring_bills_demo_all on public.recurring_bills;
create policy recurring_bills_demo_all on public.recurring_bills
  for all using (user_id = 'user-001') with check (user_id = 'user-001');

-- budgets
drop policy if exists budgets_demo_all on public.budgets;
create policy budgets_demo_all on public.budgets
  for all using (user_id = 'user-001') with check (user_id = 'user-001');
