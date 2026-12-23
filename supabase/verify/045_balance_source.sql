-- Read-only verification after applying 045. Every column should be true.
select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='financial_settings' and column_name='balance_source') as source_column,
  exists(select 1 from pg_constraint where conrelid='public.financial_settings'::regclass and conname='financial_settings_balance_source_check') as source_check;
