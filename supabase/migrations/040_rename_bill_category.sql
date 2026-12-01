-- The expense category "บิล" read like the "บิล" page (recurring bills) though it holds utility payments such as
-- electricity, water and internet. Rename it "สาธารณูปโภค". Apply after 039. Safe to re-run.
--
-- Categories are stored as text: rename every stored value, the category_rules check, and the two functions
-- that validate the category list (save_transaction_analysis, bulk_categorize). Like 038, the functions are
-- rewritten from their live definitions, so only the list changes.
begin;

-- 1. Stored values.
update public.expenses set category = 'สาธารณูปโภค' where category = 'บิล';
update public.recurring_bills set category = 'สาธารณูปโภค' where category = 'บิล';
update public.budgets set category = 'สาธารณูปโภค' where category = 'บิล';
update public.transaction_annotations set analysis_category = 'สาธารณูปโภค'
  where analysis_category = 'บิล' and expense_id is not null;

-- 2. Category rules: swap the table check (Postgres named it; find it by its definition), then the rows.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.category_rules'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%ช้อปปิ้ง%'
  loop
    execute format('alter table public.category_rules drop constraint %I', c.conname);
  end loop;
end $$;
update public.category_rules set category = 'สาธารณูปโภค' where direction = 'expense' and category = 'บิล';
alter table public.category_rules add constraint category_rules_category_check check (
  (direction = 'expense' and category in ('อาหาร','เดินทาง','ช้อปปิ้ง','สาธารณูปโภค','สุขภาพ','บันเทิง','การศึกษา','ที่อยู่อาศัย','อื่น ๆ'))
  or (direction = 'income' and category in ('เงินเดือน','โบนัส','ฟรีแลนซ์','ขายของ','ดอกเบี้ย/เงินปันผล','อื่น ๆ'))
);

-- 3. Functions that validate the expense category list.
do $$
declare f record;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('save_transaction_analysis', 'bulk_categorize')
      and pg_get_functiondef(p.oid) like '%''ช้อปปิ้ง'',''บิล'',''สุขภาพ''%'
  loop
    execute replace(pg_get_functiondef(f.oid), $q$'ช้อปปิ้ง','บิล','สุขภาพ'$q$, $q$'ช้อปปิ้ง','สาธารณูปโภค','สุขภาพ'$q$);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
