-- 014_line_link_codes.sql
--
-- Self-service LINE account linking. profiles.line_user_id is
-- server-managed (012 revokes it from the authenticated role), so the
-- web user cannot set it directly. Instead the dashboard issues a
-- short-lived 6-digit pairing code into this table (the owner's own
-- session writes it), and the LINE webhook consumes the code over the
-- service-role connection when the user sends "/link <code>" from the
-- LINE account they want linked. Possession of the code IS the proof;
-- it expires in 10 minutes and is deleted on use.
--
-- One row per dashboard user (upsert on user_id): a fresh request
-- replaces any outstanding code.

create table if not exists public.line_link_codes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.line_link_codes enable row level security;

-- Owner may read and (re)issue their own code; the webhook consumes
-- codes on the service-role connection, which bypasses RLS.
drop policy if exists line_link_codes_select_own on public.line_link_codes;
create policy line_link_codes_select_own on public.line_link_codes
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists line_link_codes_write_own on public.line_link_codes;
create policy line_link_codes_write_own on public.line_link_codes
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists line_link_codes_update_own on public.line_link_codes;
create policy line_link_codes_update_own on public.line_link_codes
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists line_link_codes_code_idx
  on public.line_link_codes (code);
