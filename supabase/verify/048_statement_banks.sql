-- Read-only verification after applying 048. Every column should be true.
select
  exists(select 1 from pg_constraint where conrelid='public.expenses'::regclass and conname='expenses_source_check'
    and pg_get_constraintdef(oid) like '%import_[a-z]{2,12}%') as expense_sources_open_to_banks,
  (select prosrc from pg_proc where oid='public.guard_statement_record()'::regprocedure) like '%upper(substring(new.source from 8))%' as origin_bank_matches_source,
  (select prosrc from pg_proc where oid='public.apply_statement_category_rule()'::regprocedure) like '%import_csv%' as category_rules_for_every_statement_source,
  not has_function_privilege('authenticated','public.apply_statement_category_rule()','EXECUTE') as rule_trigger_not_callable;
