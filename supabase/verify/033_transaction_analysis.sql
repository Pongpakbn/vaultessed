-- Read-only verification after migrations 031,032,033.
select table_name,column_name,data_type from information_schema.columns
where table_schema='public' and
  (table_name in ('financial_accounts','account_transfers','transaction_annotations','transaction_analysis')
   or (table_name in ('expenses','incomes') and column_name='occurred_at'))
order by table_name,ordinal_position;

select tablename,policyname,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename in ('financial_accounts','account_transfers','transaction_annotations')
order by tablename,policyname;

select c.relname,c.relrowsecurity,c.reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('financial_accounts','account_transfers','transaction_annotations','transaction_analysis');

select p.proname,p.prosecdef,p.proconfig,p.proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('owned_transaction','save_transaction_analysis','record_refund','clear_refund_link','record_account_transfer','link_transfer_leg','remove_account_transfer')
order by p.proname;

select event_object_table,trigger_name,action_timing,event_manipulation from information_schema.triggers
where trigger_schema='public' and trigger_name in ('expenses_transfer_integrity','incomes_transfer_integrity','bills_transfer_integrity','expenses_refund_integrity','incomes_refund_integrity','expenses_occurrence_time','incomes_occurrence_time','transfers_before_delete')
order by event_object_table,trigger_name,event_manipulation;
