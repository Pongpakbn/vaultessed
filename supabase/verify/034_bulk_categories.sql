-- Read-only verification, no financial rows returned.
select
 to_regclass('public.category_rules') is not null as rules_table,
 (select relrowsecurity from pg_class where oid='public.category_rules'::regclass) as rules_rls,
 has_table_privilege('authenticated','public.category_rules','select') as authenticated_read,
 not has_table_privilege('authenticated','public.category_rules','insert,update,delete') as rpc_only_writes,
 has_function_privilege('authenticated','public.bulk_categorize(text,uuid[],text,boolean)','execute') as batch_rpc,
 not has_function_privilege('anon','public.bulk_categorize(text,uuid[],text,boolean)','execute') as no_anon_batch,
 not has_function_privilege('authenticated','public.category_match_text(jsonb,text)','execute') as private_helper,
 not has_function_privilege('authenticated','public.apply_statement_category_rule()','execute') as private_trigger,
 (select count(*)=2 from pg_trigger where tgname in ('apply_expense_category_rule','apply_income_category_rule') and not tgisinternal) as both_import_triggers;
