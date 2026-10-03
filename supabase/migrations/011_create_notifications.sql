-- ============================================================
-- 011_create_notifications — Notification MVP (settings + send log)
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–010. Idempotent — safe to re-run.
--
-- Supersedes 010_line_notifications: its two tables are dropped
-- below (if they were ever created) because this migration's
-- notification_settings/notification_logs replace them with the
-- 5-toggle, opt-in model. Nothing else ever read those tables.
--
--   • notification_settings — one row per user, all switches OFF by
--     default (opt-in; the user turns each notification type on from
--     /settings/notifications or /notify in LINE).
--   • notification_logs — one row per notification attempt. The
--     UNIQUE (user_id, notification_type, period_key) constraint IS
--     the idempotency guarantee: the insert (status 'pending')
--     reserves the send, so a double-run job can never notify twice.
--
-- Rows cascade away with the profile (account deletion).
-- No secrets in migrations, ever.
-- ============================================================

create extension if not exists moddatetime;

-- ---------- Superseded 010 tables (safe whether or not 010 ran) ----------

drop table if exists public.line_notification_log;
drop table if exists public.line_notification_prefs;

-- ---------- Settings (5 toggles, opt-in) ----------

create table if not exists public.notification_settings (
  id                                uuid primary key default gen_random_uuid(),
  user_id                           uuid not null unique references public.profiles (id) on delete cascade,
  daily_summary_enabled             boolean not null default false,
  monthly_summary_enabled           boolean not null default false,
  bill_reminder_enabled             boolean not null default false,
  budget_warning_enabled            boolean not null default false,
  pending_receipt_reminder_enabled  boolean not null default false,
  created_at                        timestamptz not null default now(),
  updated_at                        timestamptz not null default now()
);

comment on table public.notification_settings is
  'Per-user notification switches; a missing row = everything OFF (opt-in)';

-- drop-if-exists first: `create trigger` has no IF NOT EXISTS in
-- Postgres, and the file header promises safe re-runs.
drop trigger if exists notification_settings_set_updated_at
  on public.notification_settings;
create trigger notification_settings_set_updated_at
  before update on public.notification_settings
  for each row execute function moddatetime (updated_at);

-- ---------- Send log (idempotency + observability) ----------

create table if not exists public.notification_logs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  -- One send per user per type per period, ever (see comment below);
  -- inline like 006 so it is created together with the table.
  constraint notification_logs_user_type_period_uq
    unique (user_id, notification_type, period_key),
  notification_type text not null
                    check (notification_type in (
                      'daily_summary',
                      'monthly_summary',
                      'bill_reminder',
                      'budget_warning',
                      'pending_receipt_reminder'
                    )),
  period_key        text not null,
  status            text not null default 'pending'
                    check (status in ('pending', 'sent', 'failed', 'skipped')),
  error_code        text,
  sent_at           timestamptz,
  created_at        timestamptz not null default now()
);

comment on table public.notification_logs is
  'One row per notification attempt; unique (user_id, notification_type, period_key) prevents double sends';

-- One send per user per notification type per period — EVER. The
-- scheduled job inserts status='pending' BEFORE pushing: a unique
-- violation means somebody already owns that slot (constraint is
-- declared inline on the table above, like 006).

create index if not exists notification_logs_user_created_idx
  on public.notification_logs (user_id, created_at desc);

-- ---------- RLS ----------
-- Settings: the owner reads, creates (first toggle-on) and updates
-- their own row. No delete — the row dies with the profile.
-- Logs: the owner may READ their own history only. All writes come
-- from the server-side scheduled job using the service-role
-- credential, which bypasses RLS.

alter table public.notification_settings enable row level security;
alter table public.notification_logs enable row level security;

drop policy if exists notification_settings_select_own on public.notification_settings;
create policy notification_settings_select_own on public.notification_settings
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists notification_settings_insert_own on public.notification_settings;
create policy notification_settings_insert_own on public.notification_settings
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists notification_settings_update_own on public.notification_settings;
create policy notification_settings_update_own on public.notification_settings
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists notification_logs_select_own on public.notification_logs;
create policy notification_logs_select_own on public.notification_logs
  for select to authenticated
  using (auth.uid() = user_id);
