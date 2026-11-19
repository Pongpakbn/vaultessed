-- ============================================================
-- 003_profiles_for_auth — per-user profiles for Supabase Auth
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001_create_expenses.sql and 002_expenses_rls_policies.sql.
-- WARNING: NOT safe to re-run: the drop table below deletes every profile
--   (or errors once later migrations reference profiles). Run once.
--
-- WARNING: This REPLACES the demo profiles table (text id, row 'user-001').
--   The demo profile row cannot move to a uuid id, so it is DROPPED.
--   Check what you would lose first:
--     select * from public.profiles;
--
-- What this gives you:
--   • public.profiles keyed by auth.users.id (FK, cascade on delete)
--   • discord_user_id — stays NULL until Discord is really linked
--   • a trigger on auth.users that creates the profile automatically
--     on signup, using the display_name sent at registration
--   • owner-only RLS: select/insert/update/delete via auth.uid() = id
--
-- No secrets in migrations, ever.
-- ============================================================

-- Auto-touch helper for updated_at (already created by 001; safe again).
create extension if not exists moddatetime;

-- Replace the demo table (its policies drop with it).
drop table if exists public.profiles;

-- ---------- Profiles ----------
create table public.profiles (
  -- 1:1 with auth.users — same id, removed with the account.
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text not null default 'ผู้ใช้'
                   check (char_length(display_name) between 1 and 100),
  currency         text not null default 'THB',
  starting_balance numeric(12,2) not null default 30000,
  -- NULL until a real Discord link exists — never a placeholder value.
  discord_user_id  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- One Discord account can link to at most one profile (when linked).
create unique index profiles_discord_user_id_key
  on public.profiles (discord_user_id)
  where discord_user_id is not null;

-- Keep updated_at current on every UPDATE.
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function moddatetime (updated_at);

-- ============================================================
-- RLS — owner-only, mirroring the expenses policies.
-- ============================================================
alter table public.profiles enable row level security;

-- SELECT own
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id);

-- INSERT own
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

-- UPDATE own (ownership cannot be reassigned to another id)
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- DELETE own
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete to authenticated
  using (auth.uid() = id);

-- ============================================================
-- Auto-create the profile row on signup.
-- Runs with SECURITY DEFINER so it may insert into public.profiles
-- regardless of RLS; the register form sends display_name via
-- signUp({ options: { data: { display_name } } }).
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'ผู้ใช้')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Never callable directly by API roles (trigger use only).
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
