-- Read-only verification after applying 044. Every column should be true.
select
  to_regprocedure('public.bulk_set_account(text,uuid[],uuid)') is not null
    and has_function_privilege('authenticated','public.bulk_set_account(text,uuid[],uuid)','EXECUTE')
    and not has_function_privilege('anon','public.bulk_set_account(text,uuid[],uuid)','EXECUTE') as bulk_rpc_for_owners_only,
  to_regprocedure('public.assign_account_if_missing(text,uuid,uuid)') is not null
    and has_function_privilege('authenticated','public.assign_account_if_missing(text,uuid,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.assign_account_if_missing(text,uuid,uuid)','EXECUTE') as fill_rpc_for_owners_only;
