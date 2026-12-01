-- Read-only verification after applying 041 to the database used by the app. Every column should be true.
select
  (select count(*) from information_schema.columns where table_schema='public' and table_name='financial_accounts'
    and column_name in ('kind','institution','number_last4','archived_at')) = 4 as detail_columns,
  (select count(*) from pg_constraint where conrelid='public.financial_accounts'::regclass and conname in
    ('financial_accounts_kind_check','financial_accounts_institution_check','financial_accounts_number_last4_check')) = 3 as detail_checks,
  has_table_privilege('authenticated','public.financial_accounts','DELETE') as owner_can_delete,
  to_regprocedure('public.remove_financial_account(uuid)') is not null
    and has_function_privilege('authenticated','public.remove_financial_account(uuid)','EXECUTE')
    and not has_function_privilege('anon','public.remove_financial_account(uuid)','EXECUTE') as remove_rpc_for_owners_only;
