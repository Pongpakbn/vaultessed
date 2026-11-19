-- ============================================================
-- 004_create_incomes — per-user incomes table
--
-- (Numbered 004, not 002 as originally sketched: 002/003 are already
-- applied for expenses RLS and profiles.)
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–003.
-- WARNING: NOT safe to re-run: the drop table below deletes every row.
--   Run once, on a project that has never had this table.
--
-- WARNING: Replaces the demo incomes table (text ids, user_id 'user-001').
--   It was empty at migration time — nothing to migrate.
--
-- `source` is the recording channel (web today, discord_* later) —
-- set by the application, never taken from a form.
--
-- No secrets in migrations, ever.
-- ============================================================

-- Auto-touch helper for updated_at (already created by 001; safe again).
create extension if not exists moddatetime;

-- Replace the demo table (its policies drop with it).
drop table if exists public.incomes;

-- ---------- Incomes ----------
create table public.incomes (
  id          uuid primary key default gen_random_uuid(),
  -- Must be the signed-in user's own profile row; removed with it.
  user_id     uuid not null references public.profiles (id) on delete cascade,
  amount      numeric(12,2) not null check (amount > 0),
  income_date date not null default current_date,
  income_type text not null default 'other',
  source      text not null default 'web',
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index incomes_user_date_idx
  on public.incomes (user_id, income_date desc);

-- Keep updated_at current on every UPDATE.
create trigger incomes_set_updated_at
  before update on public.incomes
  for each row execute function moddatetime (updated_at);

-- ============================================================
-- RLS — owner-only, mirroring the expenses policies.
-- ============================================================
alter table public.incomes enable row level security;

-- SELECT own
drop policy if exists incomes_select_own on public.incomes;
create policy incomes_select_own on public.incomes
  for select to authenticated
  using (auth.uid() = user_id);

-- INSERT own
drop policy if exists incomes_insert_own on public.incomes;
create policy incomes_insert_own on public.incomes
  for insert to authenticated
  with check (auth.uid() = user_id);

-- UPDATE own (ownership cannot be reassigned)
drop policy if exists incomes_update_own on public.incomes;
create policy incomes_update_own on public.incomes
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- DELETE own
drop policy if exists incomes_delete_own on public.incomes;
create policy incomes_delete_own on public.incomes
  for delete to authenticated
  using (auth.uid() = user_id);
