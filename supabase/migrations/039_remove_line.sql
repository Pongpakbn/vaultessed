-- LINE is gone. The webhook, the scheduled LINE notifications and the account link were already removed from
-- the app; this drops what they left in the database. Apply after 038. Safe to re-run.
--
-- History stays: expenses recorded through the LINE chat are kept, relabelled from line_text / line_receipt to
-- the neutral chat_text / chat_receipt (shown as "แชท" in the app). Nothing else reads the dropped objects.
begin;

-- 1. Expense sources. Allow both spellings while relabelling, then only the new one.
alter table public.expenses drop constraint if exists expenses_source_check;
alter table public.expenses add constraint expenses_source_check check (source in (
  'web', 'discord_text', 'discord_receipt', 'line_text', 'line_receipt', 'chat_text', 'chat_receipt', 'import_csv', 'import_scb'
));
update public.expenses set source = 'chat_text' where source = 'line_text';
update public.expenses set source = 'chat_receipt' where source = 'line_receipt';
alter table public.expenses drop constraint expenses_source_check;
alter table public.expenses add constraint expenses_source_check check (source in (
  'web', 'discord_text', 'discord_receipt', 'chat_text', 'chat_receipt', 'import_csv', 'import_scb'
));

-- 2. Recording a bill payment no longer accepts the LINE source. Like 038, the live definition is read from the
--    catalog and only that list changes, so roles, grants and 038's current_user_id() stay as deployed.
do $$
declare f record;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'record_bill_payment_for_user'
      and pg_get_functiondef(p.oid) like '%(''web'',''line_text'',''discord_text'')%'
  loop
    execute replace(pg_get_functiondef(f.oid), $q$('web','line_text','discord_text')$q$, $q$('web','discord_text')$q$);
  end loop;
end $$;

-- 3. Tables only the LINE integration used: account-link codes and attempts, the webhook redelivery guard, and
--    the notification settings and send log (LINE was their only channel).
drop table if exists public.line_link_attempts;
drop table if exists public.line_link_codes;
drop table if exists public.webhook_event_log;
drop table if exists public.notification_logs;
drop table if exists public.notification_settings;
drop table if exists public.line_notification_log;
drop table if exists public.line_notification_prefs;

-- 4. The account link itself.
drop index if exists public.profiles_line_user_id_key;
alter table public.profiles drop column if exists line_user_id;

notify pgrst, 'reload schema';
commit;
