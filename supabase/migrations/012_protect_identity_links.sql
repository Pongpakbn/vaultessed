-- 012_protect_identity_links.sql
--
-- discord_user_id / line_user_id are identity columns: the bots resolve
-- message ownership from them, so whoever controls the value controls
-- where chat-submitted money lands. RLS (003) only checks ROW ownership
-- — every column of your own row was writable, so any signed-in user
-- could claim an unlinked Discord/LINE id over PostgREST and receive
-- the victim's /expense texts and receipt OCR results (and the unique
-- index would then block the victim from ever linking their own id).
--
-- Close it at the database: anon/authenticated lose INSERT/UPDATE on
-- exactly these two columns. Legitimate writers are server code on the
-- service-role connection (Discord OAuth callback + unlink routes;
-- LINE links via SQL) — they carry their own session-derived user id,
-- never a client-supplied one.
--
-- REVOKE is naturally idempotent; re-running changes nothing.

revoke update (discord_user_id, line_user_id) on table public.profiles
  from anon, authenticated;

revoke insert (discord_user_id, line_user_id) on table public.profiles
  from anon, authenticated;
