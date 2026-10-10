-- 030_profile_username.sql
--
-- RUN BEFORE deploying the app version that logs in by username: that
-- build looks the email up through login_email_for_username() and
-- signs up with a username, both of which need this file. Older builds
-- never touch the column, and every insert path below fills it, so
-- applying early is safe. Idempotent.
--
-- Login moves from email to username. The email stays on auth.users
-- (Supabase Auth signs in by email, and confirmation and password-reset
-- mail need it); the server maps username -> email with the service
-- role and never hands the email to the browser.
--
-- Username rule, shared with src/lib/auth.ts (USERNAME_PATTERN):
-- 3-20 characters of a-z, 0-9, "_" and ".", stored lowercase.
--
-- Existing profiles get a username from the local part of their email,
-- sanitized to the rule, with a numeric suffix on collisions (oldest
-- account keeps the plain name), never empty.
--
-- Not editable by users this round: 015 left authenticated with column
-- grants on display_name (update) and id, display_name (insert) only,
-- so a new column carries no write grant. The RLS integration test
-- asserts it.

alter table public.profiles
  add column if not exists username text
    constraint profiles_username_format check (username ~ '^[a-z0-9_.]{3,20}$');

create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username));

-- A free username built from an email's local part.
create or replace function public.derive_username(p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text := left(
    regexp_replace(lower(split_part(coalesce(p_email, ''), '@', 1)), '[^a-z0-9_.]', '', 'g'),
    20
  );
  candidate text;
  n integer := 1;
begin
  if char_length(base) < 3 then
    base := 'user';
  end if;
  candidate := base;
  while exists (select 1 from public.profiles where lower(username) = candidate) loop
    n := n + 1;
    candidate := left(base, 20 - char_length(n::text)) || n::text;
  end loop;
  return candidate;
end;
$$;

revoke execute on function public.derive_username(text) from public, anon, authenticated;

-- Backfill, oldest account first.
do $$
declare
  r record;
begin
  for r in
    select p.id, u.email
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.username is null
    order by u.created_at, p.id
  loop
    update public.profiles
      set username = public.derive_username(r.email)
      where id = r.id;
  end loop;
end;
$$;

alter table public.profiles alter column username set not null;

-- Any insert without a username (ensureProfile as the signed-in user,
-- admin-created users) gets one derived from the account's email.
create or replace function public.profiles_fill_username()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.username is null then
    new.username := public.derive_username(
      (select email from auth.users where id = new.id)
    );
  end if;
  return new;
end;
$$;

revoke execute on function public.profiles_fill_username() from public, anon, authenticated;

drop trigger if exists profiles_fill_username on public.profiles;
create trigger profiles_fill_username
  before insert on public.profiles
  for each row execute function public.profiles_fill_username();

-- Signup copies the requested username. One that breaks the rule is
-- ignored (derived instead) so a malformed direct API signup still
-- succeeds; a well-formed one that is already taken fails the signup
-- with a unique violation, because silently handing out a different
-- name would leave the user unable to log in with the one they chose.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested text := lower(trim(new.raw_user_meta_data->>'username'));
begin
  insert into public.profiles (id, display_name, username)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'ผู้ใช้'),
    case when requested ~ '^[a-z0-9_.]{3,20}$' then requested end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Server-side login lookup (service role only): the browser never gets
-- a way to turn a username into an email.
create or replace function public.login_email_for_username(p_username text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(trim(p_username));
$$;

revoke execute on function public.login_email_for_username(text) from public, anon, authenticated;
grant execute on function public.login_email_for_username(text) to service_role;
