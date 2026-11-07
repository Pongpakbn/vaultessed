-- Read-only verification after applying 035 to the database used by the app.
select
  to_regclass('public.installment_plans') is not null as plans_exist,
  to_regclass('public.installment_payments') is not null as payments_exist,
  (select relrowsecurity from pg_class where oid=to_regclass('public.installment_plans')) as plans_rls,
  (select relrowsecurity from pg_class where oid=to_regclass('public.installment_payments')) as payments_rls,
  to_regprocedure('public.save_installment_plan(uuid,text,jsonb,boolean)') is not null as save_rpc,
  to_regprocedure('public.link_installment_payment(uuid,date,uuid)') is not null as link_rpc,
  to_regprocedure('public.unlink_installment_payment(uuid)') is not null as unlink_rpc,
  not has_table_privilege('authenticated','public.installment_plans','INSERT') as direct_plan_writes_blocked,
  not has_table_privilege('authenticated','public.installment_payments','INSERT') as direct_payment_writes_blocked,
  exists(select 1 from pg_trigger where tgname='expenses_guard_installment' and not tgisinternal) as expense_guard,
  exists(select 1 from pg_trigger where tgname='bill_payments_guard_installment' and not tgisinternal) as reuse_guard,
  exists(select 1 from pg_trigger where tgname='annotations_guard_installment' and not tgisinternal) as transfer_guard;
