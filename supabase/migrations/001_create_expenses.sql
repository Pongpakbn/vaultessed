-- ============================================================
-- 001_create_expenses — spec-compliant public.expenses
--
-- How to run (project has no Supabase CLI setup yet):
--   Supabase Dashboard → SQL Editor → paste this whole file → Run.
--   The statements run as one atomic batch — all or nothing.
-- WARNING: NOT safe to re-run: the drop table below deletes every expense.
--   Run once, on a project that has never had this table.
--
-- WARNING: This REPLACES the demo expenses table from the old
--   supabase/schema.sql (text ids, user_id 'user-001'). Existing
--   demo rows cannot be cast to uuid user_id, so they are DROPPED.
--   Check what you would lose first:
--     select count(*) from public.expenses;
--
-- No secrets in migrations, ever — credentials live only in
-- .env.local (gitignored) / Supabase dashboard.
-- ============================================================

-- Auto-touch helper for updated_at (Supabase built-in extension).
create extension if not exists moddatetime;

-- Replace the demo table (its policies drop with it).
drop table if exists public.expenses;

-- Demo enums are now unused — value rules live in table checks below.
drop type if exists public.expense_status;
drop type if exists public.expense_source;

-- ---------- Expenses ----------
create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  -- Real ownership only: user_id must be an existing auth user.
  user_id        uuid not null references auth.users (id) on delete cascade,
  amount         numeric(12,2) not null check (amount > 0),
  merchant_name  text,
  expense_date   date not null,
  category       text not null,
  payment_method text,
  source         text not null default 'web'
                 check (source in ('web', 'discord_text', 'discord_receipt')),
  status         text not null default 'pending'
                 check (status in ('pending', 'confirmed', 'cancelled')),
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index expenses_user_date_idx
  on public.expenses (user_id, expense_date desc);

-- Keep updated_at current on every UPDATE.
create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function moddatetime (updated_at);

-- RLS on from birth: with no policies yet this DENIES all access via
-- anon/authenticated keys (safe default). Migration 002 adds the
-- auth.uid() = user_id policies.
alter table public.expenses enable row level security;
