-- ============================================================
-- 005_create_recurring_bills — per-user recurring bills table
--
-- (Numbered 005, not 003 as originally sketched: 003/004 are already
-- applied for profiles and incomes.)
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–004.
-- WARNING: NOT safe to re-run: the drop table below deletes every row.
--   Run once, on a project that has never had this table.
--
-- WARNING: Replaces the demo recurring_bills table (text ids, user_id
--   'user-001'). It was empty at migration time — nothing to migrate.
--
-- No secrets in migrations, ever.
-- ============================================================

-- Auto-touch helper for updated_at (already created by 001; safe again).
create extension if not exists moddatetime;

-- Replace the demo table (its policies drop with it).
drop table if exists public.recurring_bills;

-- ---------- Recurring bills ----------
create table public.recurring_bills (
  id         uuid primary key default gen_random_uuid(),
  -- Must be the signed-in user's own profile row; removed with it.
  user_id    uuid not null references public.profiles (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) > 0),
  amount     numeric(12,2) not null check (amount > 0),
  due_day    smallint not null check (due_day between 1 and 31),
  category   text not null default 'bills',
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recurring_bills_user_idx
  on public.recurring_bills (user_id);

-- Keep updated_at current on every UPDATE.
create trigger recurring_bills_set_updated_at
  before update on public.recurring_bills
  for each row execute function moddatetime (updated_at);

-- ============================================================
-- RLS — owner-only, mirroring the expenses/incomes policies.
-- ============================================================
alter table public.recurring_bills enable row level security;

-- SELECT own
drop policy if exists recurring_bills_select_own on public.recurring_bills;
create policy recurring_bills_select_own on public.recurring_bills
  for select to authenticated
  using (auth.uid() = user_id);

-- INSERT own
drop policy if exists recurring_bills_insert_own on public.recurring_bills;
create policy recurring_bills_insert_own on public.recurring_bills
  for insert to authenticated
  with check (auth.uid() = user_id);

-- UPDATE own (ownership cannot be reassigned)
drop policy if exists recurring_bills_update_own on public.recurring_bills;
create policy recurring_bills_update_own on public.recurring_bills
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- DELETE own
drop policy if exists recurring_bills_delete_own on public.recurring_bills;
create policy recurring_bills_delete_own on public.recurring_bills
  for delete to authenticated
  using (auth.uid() = user_id);
