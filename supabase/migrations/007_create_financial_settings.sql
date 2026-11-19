-- ============================================================
-- 007_create_financial_settings — per-user safe-to-spend inputs
--
-- (Numbered 007, not 005 as originally sketched: 005/006 are already
-- applied for recurring_bills and budgets.)
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–006.
-- WARNING: NOT safe to re-run: the drop table below deletes every row.
--   Run once, on a project that has never had this table.
--
-- One row per user (user_id UNIQUE) holding the manual inputs of the
-- safe-to-spend MVP: current balance, safety buffer, and the next
-- expected income. No bank connection — the user maintains these.
--
-- No secrets in migrations, ever.
-- ============================================================

-- Auto-touch helper for updated_at (already created by 001; safe again).
create extension if not exists moddatetime;

-- Fresh table (new feature — nothing to replace).
drop table if exists public.financial_settings;

create table public.financial_settings (
  id                 uuid primary key default gen_random_uuid(),
  -- One settings row per user; removed with the profile/account.
  user_id            uuid not null unique references public.profiles (id) on delete cascade,
  current_balance    numeric(12,2) not null default 0 check (current_balance >= 0),
  safety_buffer      numeric(12,2) not null default 0 check (safety_buffer >= 0),
  next_income_date   date,
  next_income_amount numeric(12,2) check (next_income_amount is null or next_income_amount > 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index financial_settings_user_idx
  on public.financial_settings (user_id);

-- Keep updated_at current on every UPDATE.
create trigger financial_settings_set_updated_at
  before update on public.financial_settings
  for each row execute function moddatetime (updated_at);

-- ============================================================
-- RLS — owner-only, mirroring the previous tables' policies.
-- ============================================================
alter table public.financial_settings enable row level security;

-- SELECT own
drop policy if exists financial_settings_select_own on public.financial_settings;
create policy financial_settings_select_own on public.financial_settings
  for select to authenticated
  using (auth.uid() = user_id);

-- INSERT own
drop policy if exists financial_settings_insert_own on public.financial_settings;
create policy financial_settings_insert_own on public.financial_settings
  for insert to authenticated
  with check (auth.uid() = user_id);

-- UPDATE own (ownership cannot be reassigned)
drop policy if exists financial_settings_update_own on public.financial_settings;
create policy financial_settings_update_own on public.financial_settings
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- DELETE own
drop policy if exists financial_settings_delete_own on public.financial_settings;
create policy financial_settings_delete_own on public.financial_settings
  for delete to authenticated
  using (auth.uid() = user_id);
