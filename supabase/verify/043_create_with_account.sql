-- Read-only verification after applying 043. Every column should be true.
select
  to_regprocedure('public.create_expense_with_account(numeric,text,date,text,text,text,text,timestamptz,uuid)') is not null
    and has_function_privilege('authenticated','public.create_expense_with_account(numeric,text,date,text,text,text,text,timestamptz,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.create_expense_with_account(numeric,text,date,text,text,text,text,timestamptz,uuid)','EXECUTE') as expense_rpc_for_owners_only,
  to_regprocedure('public.create_income_with_account(numeric,text,date,text,timestamptz,uuid)') is not null
    and has_function_privilege('authenticated','public.create_income_with_account(numeric,text,date,text,timestamptz,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.create_income_with_account(numeric,text,date,text,timestamptz,uuid)','EXECUTE') as income_rpc_for_owners_only,
  to_regprocedure('public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid)') is not null
    and has_function_privilege('authenticated','public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid)','EXECUTE') as bill_rpc_for_owners_only;
