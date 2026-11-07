-- Read-only verification after 035 and 036 are installed.
select
  to_regprocedure('public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric)') is not null as reconciliation_exists,
  has_function_privilege('authenticated','public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric)','EXECUTE') as authenticated_can_reconcile,
  not has_function_privilege('anon','public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric)','EXECUTE') as anonymous_blocked;
