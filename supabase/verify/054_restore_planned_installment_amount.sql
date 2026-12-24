-- Read-only verification after applying 054. Every column should be true.
select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='installment_payments'
    and column_name='planned_amount' and data_type='numeric') as planned_amount_column,
  exists(select 1 from pg_trigger where tgrelid='public.installment_payments'::regclass
    and tgname='installment_payments_restore_planned_amount' and tgenabled='O') as restore_trigger_enabled,
  (select prosrc like '%planned_amount=expected%' from pg_proc
    where oid='public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric)'::regprocedure) as reconcile_keeps_planned_amount,
  has_function_privilege('authenticated','public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric)','EXECUTE')
    and not has_function_privilege('anon','public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric)','EXECUTE') as only_signed_in_can_reconcile,
  not has_function_privilege('authenticated','public.restore_planned_installment_amount()','EXECUTE') as restore_not_callable;
