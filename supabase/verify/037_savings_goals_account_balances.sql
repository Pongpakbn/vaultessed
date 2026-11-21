-- Read-only verification after applying 037 to the database used by the app. Every column should be true.
select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='financial_accounts' and column_name='opening_balance') as opening_balance_column,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='financial_accounts' and column_name='opening_balance_date') as opening_balance_date_column,
  exists(select 1 from pg_constraint where conname='financial_accounts_opening_balance_check') as opening_balance_check,
  to_regclass('public.savings_goals') is not null as goals_exist,
  (select relrowsecurity from pg_class where oid=to_regclass('public.savings_goals')) as goals_rls,
  exists(select 1 from pg_policies where schemaname='public' and tablename='savings_goals' and policyname='savings_goals_own') as goals_owner_policy,
  not has_table_privilege('anon','public.savings_goals','SELECT') as goals_hidden_from_anon,
  has_table_privilege('authenticated','public.savings_goals','INSERT') as goals_writable_by_owner,
  exists(select 1 from pg_trigger where tgname='savings_goals_touch' and not tgisinternal) as goals_touch_trigger;
