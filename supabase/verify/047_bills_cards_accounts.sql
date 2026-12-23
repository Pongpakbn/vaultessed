-- Read-only verification after applying 047. Every column should be true.
select
  (select count(*) from information_schema.columns where table_schema='public'
    and ((table_name='recurring_bills' and column_name in ('account_id','card_account_id'))
      or (table_name='installment_plans' and column_name='account_id')
      or (table_name='financial_accounts' and column_name in ('statement_day','due_day'))))=5 as columns_present,
  exists(select 1 from pg_constraint where conrelid='public.financial_accounts'::regclass and conname='financial_accounts_cycle_days_check') as cycle_days_check,
  exists(select 1 from pg_trigger where tgrelid='public.recurring_bills'::regclass and tgname='recurring_bills_accounts' and not tgisinternal) as bill_accounts_guard,
  to_regprocedure('public.save_installment_plan(uuid,text,jsonb,boolean,uuid)') is not null
    and to_regprocedure('public.save_installment_plan(uuid,text,jsonb,boolean)') is null
    and has_function_privilege('authenticated','public.save_installment_plan(uuid,text,jsonb,boolean,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.save_installment_plan(uuid,text,jsonb,boolean,uuid)','EXECUTE') as installment_rpc_replaced,
  not has_function_privilege('authenticated','public.expense_pays_other_bill(uuid,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.expense_pays_other_bill(uuid,uuid)','EXECUTE') as helper_not_callable_directly,
  has_function_privilege('service_role','public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid)','EXECUTE')
    and not has_function_privilege('authenticated','public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid)','EXECUTE') as bot_rpc_unchanged;
