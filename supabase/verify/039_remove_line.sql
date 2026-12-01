-- Read-only verification after applying 039 to the database used by the app. Every column should be true.
select
  not exists(select 1 from public.expenses where source in ('line_text','line_receipt')) as no_line_sources_left,
  exists(select 1 from pg_constraint where conrelid='public.expenses'::regclass and conname='expenses_source_check'
    and pg_get_constraintdef(oid) like '%chat_text%' and pg_get_constraintdef(oid) not like '%line_text%') as source_check_uses_chat,
  to_regclass('public.line_link_codes') is null and to_regclass('public.line_link_attempts') is null
    and to_regclass('public.webhook_event_log') is null as line_tables_dropped,
  to_regclass('public.notification_settings') is null and to_regclass('public.notification_logs') is null as notification_tables_dropped,
  not exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles'
    and column_name='line_user_id') as line_user_id_dropped,
  not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
    and p.proname='record_bill_payment_for_user' and pg_get_functiondef(p.oid) like '%line_text%') as bill_payment_refuses_line,
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p')) as all_public_tables_still_have_rls;
