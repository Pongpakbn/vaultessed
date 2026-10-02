-- ============================================================
-- 009_add_line_integration — LINE Messaging API intake
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–008. Idempotent — safe to re-run.
--
-- What this gives you:
--   • profiles.line_user_id — NULL until the dashboard account is
--     linked to a LINE user; the LINE webhook resolves ownership
--     exclusively from this column (never from message text)
--   • expenses.source also accepts 'line_text' and 'line_receipt'
--     — every previous value keeps working, the Discord bot is
--     unaffected and discord_user_id/discord_* rows are untouched
--
-- No secrets in migrations, ever.
-- ============================================================

-- ---------- profiles: LINE account link ----------

alter table public.profiles
  add column if not exists line_user_id text;

comment on column public.profiles.line_user_id is
  'LINE user id (starts with U) — NULL until linked; webhook writes are keyed on it';

-- One LINE account can link to at most one profile (when linked).
create unique index if not exists profiles_line_user_id_key
  on public.profiles (line_user_id)
  where line_user_id is not null;

-- ---------- expenses: new sources ----------
-- 001 created this CHECK unnamed, so Postgres auto-named it
-- expenses_source_check. Drop + re-add is idempotent as a pair and
-- widens the allowed list without touching existing rows.
alter table public.expenses drop constraint if exists expenses_source_check;

alter table public.expenses
  add constraint expenses_source_check
  check (source in (
    'web',
    'discord_text',
    'discord_receipt',
    'line_text',
    'line_receipt'
  ));
