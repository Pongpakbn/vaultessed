-- Read-only verification after applying 051. Every column should be true.
-- tgenabled 'D' = disabled. The triggers must still exist so they can be enabled again.
select
  (select tgenabled='D' from pg_trigger where tgrelid='public.expenses'::regclass and tgname='apply_expense_category_rule' and not tgisinternal) as expense_rule_trigger_disabled,
  (select tgenabled='D' from pg_trigger where tgrelid='public.incomes'::regclass and tgname='apply_income_category_rule' and not tgisinternal) as income_rule_trigger_disabled,
  to_regclass('public.category_rules') is not null as saved_rules_kept;
