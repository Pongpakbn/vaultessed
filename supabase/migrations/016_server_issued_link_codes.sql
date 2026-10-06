-- 016_server_issued_link_codes.sql
--
-- RUN ONLY AFTER the app version whose /api/integrations/line/code
-- route writes with the service-role client is deployed. Older builds
-- write the code with the user's session and would fail after this.
--
-- 014's RLS let the owner write any code and expiry they liked (e.g.
-- "123456" valid forever, then trick someone into sending
-- "/link 123456"), and code was not unique. Codes are now issued by
-- the server route on the service-role connection; the web roles keep
-- no access at all. Idempotent.

drop policy if exists line_link_codes_select_own on public.line_link_codes;
drop policy if exists line_link_codes_write_own on public.line_link_codes;
drop policy if exists line_link_codes_update_own on public.line_link_codes;

revoke all on table public.line_link_codes from anon, authenticated;

-- Expired codes are useless and could collide with the unique index.
delete from public.line_link_codes where expires_at < now();

drop index if exists public.line_link_codes_code_idx;
create unique index if not exists line_link_codes_code_key
  on public.line_link_codes (code);
