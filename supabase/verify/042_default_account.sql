-- Read-only verification after applying 042 to the database used by the app. Every column should be true.
select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='financial_accounts' and column_name='is_default') as default_column,
  to_regclass('public.financial_accounts_one_default_idx') is not null as one_default_index,
  exists(select 1 from pg_constraint where conrelid='public.financial_accounts'::regclass and conname='financial_accounts_default_visible_check') as default_visible_check,
  exists(select 1 from pg_trigger where tgrelid='public.financial_accounts'::regclass and tgname='financial_accounts_first_default') as first_default_trigger,
  to_regprocedure('public.set_default_account(uuid)') is not null
    and has_function_privilege('authenticated','public.set_default_account(uuid)','EXECUTE')
    and not has_function_privilege('anon','public.set_default_account(uuid)','EXECUTE') as set_rpc_for_owners_only,
  to_regprocedure('public.clear_default_account()') is not null
    and has_function_privilege('authenticated','public.clear_default_account()','EXECUTE')
    and not has_function_privilege('anon','public.clear_default_account()','EXECUTE') as clear_rpc_for_owners_only;
