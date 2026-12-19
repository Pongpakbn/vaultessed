-- Stop auto-categorizing imported rows while the category-rule UI is removed. Apply after 050. Safe to re-run.
-- Only the two insert triggers are disabled; the function, the category_rules table and any saved rules stay, so
-- nothing is lost and this can be undone:
--   alter table public.expenses enable trigger apply_expense_category_rule;
--   alter table public.incomes  enable trigger apply_income_category_rule;
begin;

alter table public.expenses disable trigger apply_expense_category_rule;
alter table public.incomes disable trigger apply_income_category_rule;

notify pgrst,'reload schema';
commit;
