-- Read-only verification after applying 046. Every column should be true.
select
  to_regclass('public.transfer_match_dismissals') is not null as dismissals_table,
  coalesce((select relrowsecurity from pg_class where oid='public.transfer_match_dismissals'::regclass),false) as dismissals_rls,
  not has_table_privilege('authenticated','public.transfer_match_dismissals','INSERT') as dismissals_written_by_rpc_only,
  to_regprocedure('public.dismiss_transfer_match(uuid,uuid)') is not null
    and has_function_privilege('authenticated','public.dismiss_transfer_match(uuid,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.dismiss_transfer_match(uuid,uuid)','EXECUTE') as dismiss_rpc_for_owners_only,
  to_regprocedure('public.link_transfer_pairs(jsonb)') is not null
    and has_function_privilege('authenticated','public.link_transfer_pairs(jsonb)','EXECUTE')
    and not has_function_privilege('anon','public.link_transfer_pairs(jsonb)','EXECUTE') as link_rpc_for_owners_only;
