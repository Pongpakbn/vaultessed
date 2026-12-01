-- Read-only verification after applying 040 to the database used by the app. Every column should be true.
select
  not exists(select 1 from public.expenses where category='บิล')
    and not exists(select 1 from public.recurring_bills where category='บิล')
    and not exists(select 1 from public.budgets where category='บิล')
    and not exists(select 1 from public.category_rules where category='บิล')
    and not exists(select 1 from public.transaction_annotations where analysis_category='บิล' and expense_id is not null) as no_bill_category_left,
  exists(select 1 from pg_constraint where conrelid='public.category_rules'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%สาธารณูปโภค%') as rules_accept_new_name,
  not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
    and p.proname in ('save_transaction_analysis','bulk_categorize') and pg_get_functiondef(p.oid) like '%''บิล''%') as functions_use_new_name,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
    and p.proname in ('save_transaction_analysis','bulk_categorize') and pg_get_functiondef(p.oid) like '%สาธารณูปโภค%') = 2 as both_functions_rewritten;
