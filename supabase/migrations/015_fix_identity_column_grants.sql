-- 015_fix_identity_column_grants.sql
--
-- 012 revoked UPDATE/INSERT on (discord_user_id, line_user_id) only at
-- the COLUMN level. Supabase grants anon/authenticated table-level
-- privileges on every public table, and Postgres ignores a column-level
-- REVOKE while the table-level grant stands, so has_column_privilege
-- still returned true for both identity columns after 012 ran. Any
-- signed-in user could PATCH their own profile's discord_user_id to
-- someone else's (public) Discord id and receive that person's chat
-- expenses and receipt OCR.
--
-- Fix: drop the table-level write grants, then grant back exactly the
-- columns the web app writes as the signed-in user:
--   UPDATE  display_name, currency, starting_balance  (settings page)
--   INSERT  id, display_name                          (ensureProfile)
-- Identity columns stay writable only by the service role.
--
-- Safe to run before or after any app deploy: no shipped code writes
-- another profiles column with the user's session. Idempotent.

revoke insert, update on table public.profiles from anon, authenticated;

grant update (display_name, currency, starting_balance)
  on table public.profiles to authenticated;

grant insert (id, display_name)
  on table public.profiles to authenticated;
