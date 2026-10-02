-- ============================================================
-- 010_line_notifications — LINE scheduled-notification support
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–009. Idempotent — safe to re-run.
--
-- Adds TWO new tables (main schema untouched):
--   • line_notification_prefs — per-user on/off switches for the two
--     scheduled notifications. A MISSING row means "enabled" (the
--     default), so existing linked users need no backfill.
--   • line_notification_log — one row per sent notification, with a
--     unique (user_id, dedup_key) index: the idempotency guarantee
--     that a redelivered/double-run job can never notify twice.
--
-- Rows cascade away with the profile (account deletion).
-- No secrets in migrations, ever.
-- ============================================================

create extension if not exists moddatetime;

-- ---------- Preferences ----------

create table if not exists public.line_notification_prefs (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  bills_enabled   boolean not null default true,
  pending_enabled boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.line_notification_prefs is
  'LINE notification switches per user; a missing row = all enabled';

create trigger line_notification_prefs_set_updated_at
  before update on public.line_notification_prefs
  for each row execute function moddatetime (updated_at);

-- ---------- Send log (idempotency) ----------

create table if not exists public.line_notification_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('bills', 'pending')),
  dedup_key  text not null,
  status     text not null default 'sent'
             check (status in ('sent', 'failed', 'skipped')),
  sent_at    timestamptz not null default now()
);

comment on table public.line_notification_log is
  'One row per LINE notification attempt; unique (user_id, dedup_key) prevents double sends';

-- One notification per user per dedup key, ever.
create unique index if not exists line_notification_log_user_key_uq
  on public.line_notification_log (user_id, dedup_key);

create index if not exists line_notification_log_user_kind_idx
  on public.line_notification_log (user_id, kind, sent_at desc);

-- ---------- RLS (owner-only; the cron job writes via service role) ----------

alter table public.line_notification_prefs enable row level security;
alter table public.line_notification_log enable row level security;

drop policy if exists line_notification_prefs_select_own on public.line_notification_prefs;
create policy line_notification_prefs_select_own on public.line_notification_prefs
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists line_notification_prefs_write_own on public.line_notification_prefs;
create policy line_notification_prefs_write_own on public.line_notification_prefs
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists line_notification_prefs_update_own on public.line_notification_prefs;
create policy line_notification_prefs_update_own on public.line_notification_prefs
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists line_notification_log_select_own on public.line_notification_log;
create policy line_notification_log_select_own on public.line_notification_log
  for select to authenticated
  using (auth.uid() = user_id);
