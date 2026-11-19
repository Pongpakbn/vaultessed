-- ============================================================
-- 006_create_budgets — per-user monthly category budgets
--
-- (Numbered 006, not 004 as originally sketched: 001–005 are already
-- applied for expenses, profiles, incomes and recurring bills.)
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–005.
-- WARNING: NOT safe to re-run: the drop table below deletes every row.
--   Run once, on a project that has never had this table.
--
-- WARNING: Replaces the demo budgets table (text ids, user_id 'user-001').
--   It was empty at migration time — nothing to migrate.
--
-- Integrity rules:
--   • month_start must be the FIRST day of a month (CHECK date_trunc)
--   • one budget per (user, category, month) — UNIQUE constraint
--
-- No secrets in migrations, ever.
-- ============================================================

-- Auto-touch helper for updated_at (already created by 001; safe again).
create extension if not exists moddatetime;

-- Replace the demo table (its policies drop with it).
drop table if exists public.budgets;

-- ---------- Budgets ----------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  -- Must be the signed-in user's own profile row; removed with it.
  user_id     uuid not null references public.profiles (id) on delete cascade,
  category    text not null check (char_length(btrim(category)) > 0),
  month_start date not null
              check (month_start = date_trunc('month', month_start)::date),
  amount      numeric(12,2) not null check (amount > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- One budget per category per month per user.
  unique (user_id, category, month_start)
);

create index budgets_user_month_idx
  on public.budgets (user_id, month_start desc);

-- Keep updated_at current on every UPDATE.
create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function moddatetime (updated_at);

-- ============================================================
-- RLS — owner-only, mirroring the previous tables' policies.
-- ============================================================
alter table public.budgets enable row level security;

-- SELECT own
drop policy if exists budgets_select_own on public.budgets;
create policy budgets_select_own on public.budgets
  for select to authenticated
  using (auth.uid() = user_id);

-- INSERT own
drop policy if exists budgets_insert_own on public.budgets;
create policy budgets_insert_own on public.budgets
  for insert to authenticated
  with check (auth.uid() = user_id);

-- UPDATE own (ownership cannot be reassigned)
drop policy if exists budgets_update_own on public.budgets;
create policy budgets_update_own on public.budgets
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- DELETE own
drop policy if exists budgets_delete_own on public.budgets;
create policy budgets_delete_own on public.budgets
  for delete to authenticated
  using (auth.uid() = user_id);
