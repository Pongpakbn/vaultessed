-- Read-only checks for the final application schema after migrations 001-054.
with checks(check_name, passed) as (
  select '01 Application tables (10)', count(*)=10 from information_schema.tables
    where table_schema='public' and table_type='BASE TABLE' and table_name in
    ('expenses','profiles','incomes','recurring_bills','budgets','financial_settings',
     'bill_payments','financial_accounts','account_transfers','transaction_annotations')
  union all select '02 All public tables have RLS', coalesce(bool_and(c.relrowsecurity),false)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')
  union all select '03 Statement provenance columns', count(*)=2 from information_schema.columns
    where table_schema='public' and table_name in ('expenses','incomes') and column_name='statement_origin' and data_type='jsonb'
  union all select '04 Actual transaction time columns', count(*)=2 from information_schema.columns
    where table_schema='public' and table_name in ('expenses','incomes') and column_name='occurred_at' and data_type='timestamp with time zone'
  union all select '05 Statement immutability triggers enabled', count(*)=2
    from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and t.tgname in ('expenses_statement_read_only','incomes_statement_read_only') and t.tgenabled='O'
  union all select '06 SCB source supported', exists(select 1 from pg_constraint where conrelid='public.expenses'::regclass
    and conname='expenses_source_check' and (pg_get_constraintdef(oid) like '%import_scb%' or pg_get_constraintdef(oid) like '%import_[a-z]{2,12}%'))
  union all select '07 Analysis view uses caller RLS', exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='transaction_analysis' and c.reloptions @> array['security_invoker=true'])
  union all select '08 Integrity triggers enabled (8)', count(*)=8
    from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and t.tgname in ('expenses_transfer_integrity','incomes_transfer_integrity','bills_transfer_integrity',
      'expenses_refund_integrity','incomes_refund_integrity','expenses_occurrence_time','incomes_occurrence_time','transfers_before_delete') and t.tgenabled='O'
  union all select '09 Authenticated finance RPCs (8)', count(*)=8 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('save_transaction_analysis','record_refund','clear_refund_link','record_account_transfer',
      'link_transfer_leg','remove_account_transfer','record_bill_payment','copy_previous_month_budgets')
      and has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE')
  union all select '10 Private helpers cannot be called by clients', not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('owned_transaction','record_bill_payment_for_user','pay_recurring_bill_for_user','login_email_for_username','derive_username')
    and (has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('anon',p.oid,'EXECUTE')))
  union all select '11 Analysis writes require RPCs', not has_table_privilege('authenticated','public.transaction_annotations','INSERT')
    and not has_table_privilege('authenticated','public.transaction_annotations','UPDATE')
    and not has_table_privilege('authenticated','public.account_transfers','INSERT')
    and not has_table_privilege('authenticated','public.account_transfers','UPDATE')
  union all select '12 Username identity protection', not has_column_privilege('authenticated','public.profiles','discord_user_id','UPDATE')
    and has_column_privilege('authenticated','public.profiles','display_name','UPDATE')
  union all select '13 Signup profile trigger enabled', exists(select 1 from pg_trigger where tgrelid='auth.users'::regclass and tgname='on_auth_user_created' and tgenabled='O')
  union all select '14 Obsolete CSV import removed', to_regclass('public.import_batches') is null
    and to_regprocedure('public.import_expenses(text,jsonb)') is null and to_regprocedure('public.import_transactions(text,jsonb,jsonb)') is null
  union all select '15 Balance checkpoint and savings ready', count(*)=3 from information_schema.columns
    where table_schema='public' and table_name='financial_settings' and column_name in ('balance_as_of','planned_savings','income_day')
  union all select '17 LINE integration removed (039)', to_regclass('public.line_link_codes') is null
    and to_regclass('public.notification_settings') is null and to_regclass('public.webhook_event_log') is null
    and not exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='line_user_id')
  union all select '18 Utilities category renamed (040)', not exists(select 1 from public.expenses where category='บิล')
    and exists(select 1 from pg_constraint where conrelid='public.category_rules'::regclass and pg_get_constraintdef(oid) like '%สาธารณูปโภค%')
  union all select '19 Account details and removal (041)', (select count(*) from information_schema.columns where table_schema='public'
    and table_name='financial_accounts' and column_name in ('kind','institution','number_last4','archived_at'))=4
    and has_function_privilege('authenticated','public.remove_financial_account(uuid)','EXECUTE')
    and not has_function_privilege('anon','public.remove_financial_account(uuid)','EXECUTE')
  union all select '20 Default account (042)', exists(select 1 from information_schema.columns where table_schema='public'
    and table_name='financial_accounts' and column_name='is_default')
    and has_function_privilege('authenticated','public.set_default_account(uuid)','EXECUTE')
    and not has_function_privilege('anon','public.set_default_account(uuid)','EXECUTE')
  union all select '21 Create with account (043)', to_regprocedure('public.create_expense_with_account(numeric,text,date,text,text,text,text,timestamptz,uuid)') is not null
    and to_regprocedure('public.create_income_with_account(numeric,text,date,text,timestamptz,uuid)') is not null
    and to_regprocedure('public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid)') is not null
  union all select '22 Bulk account (044)', to_regprocedure('public.bulk_set_account(text,uuid[],uuid)') is not null
    and to_regprocedure('public.assign_account_if_missing(text,uuid,uuid)') is not null
  union all select '23 Balance source (045)', exists(select 1 from information_schema.columns where table_schema='public'
    and table_name='financial_settings' and column_name='balance_source')
  union all select '24 Transfer matching (046)', to_regclass('public.transfer_match_dismissals') is not null
    and to_regprocedure('public.link_transfer_pairs(jsonb)') is not null
  union all select '25 Bills, cards and installments with accounts (047)', (select count(*) from information_schema.columns where table_schema='public'
    and ((table_name='recurring_bills' and column_name in ('account_id','card_account_id'))
      or (table_name='installment_plans' and column_name='account_id')
      or (table_name='financial_accounts' and column_name in ('statement_day','due_day'))))=5
    and to_regprocedure('public.save_installment_plan(uuid,text,jsonb,boolean,uuid)') is not null
    and to_regprocedure('public.save_installment_plan(uuid,text,jsonb,boolean)') is null
    and has_function_privilege('authenticated','public.save_installment_plan(uuid,text,jsonb,boolean,uuid)','EXECUTE')
    and not has_function_privilege('anon','public.save_installment_plan(uuid,text,jsonb,boolean,uuid)','EXECUTE')
  union all select '26 Statements from other banks (048)', exists(select 1 from pg_constraint where conrelid='public.expenses'::regclass
      and conname='expenses_source_check' and pg_get_constraintdef(oid) like '%import_[a-z]{2,12}%')
    and (select prosrc from pg_proc where oid='public.guard_statement_record()'::regprocedure) like '%upper(substring(new.source from 8))%'
    and (select prosrc from pg_proc where oid='public.apply_statement_category_rule()'::regprocedure) like '%import_csv%'
  union all select '27 Bill payments cover periods (053)', (select count(*) from information_schema.columns where table_schema='public'
    and ((table_name='bill_payments' and column_name in ('covers_from','covers_to')) or (table_name='recurring_bills' and column_name='settled_through')))=3
    and (select prosrc from pg_proc where oid='public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid)'::regprocedure) like '%settled_through%'
  union all select '28 Unlinking restores the planned installment amount (054)', exists(select 1 from information_schema.columns
      where table_schema='public' and table_name='installment_payments' and column_name='planned_amount')
    and exists(select 1 from pg_trigger where tgrelid='public.installment_payments'::regclass
      and tgname='installment_payments_restore_planned_amount' and tgenabled='O')
  union all select '16 No anonymous/public RLS policies', not exists(select 1 from pg_policies
    where schemaname='public' and (roles @> array['anon']::name[] or roles @> array['public']::name[]))
)
select check_name, case when passed then 'PASS' else 'FAIL' end as result from checks order by check_name;
