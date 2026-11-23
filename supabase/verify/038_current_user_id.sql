-- Read-only verification after applying 038 to the database used by the app. Every column should be true.
select
  to_regprocedure('public.current_user_id()') is not null as helper_exists,
  not exists(select 1 from pg_policies where schemaname='public'
    and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')) as no_policy_calls_auth_uid,
  not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname<>'current_user_id' and p.prosrc like '%auth.uid()%') as no_function_calls_auth_uid,
  has_function_privilege('authenticated','public.current_user_id()','execute') as helper_callable_by_authenticated,
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p')) as all_public_tables_still_have_rls;
