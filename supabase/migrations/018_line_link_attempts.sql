-- 018_line_link_attempts.sql
--
-- RUN BEFORE deploying the app version whose /link handler reads this
-- table; older builds never touch it, so applying early is safe.
--
-- A pairing code is 6 digits, so without a limit one LINE account
-- could walk the code space with "/link <guess>". The webhook counts
-- wrong codes per LINE user in a rolling window and stops checking
-- codes once the limit is hit (src/lib/data/line-link.ts). Only the
-- service-role connection touches this table. Idempotent.

create table if not exists public.line_link_attempts (
  line_user_id text primary key,
  failed_count integer not null default 0 check (failed_count >= 0),
  window_started_at timestamptz not null default now()
);

alter table public.line_link_attempts enable row level security;

revoke all on table public.line_link_attempts from anon, authenticated;
