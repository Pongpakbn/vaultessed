-- Category-only batch writes and exact, per-user rules for future SCB imports.
begin;
create table public.category_rules (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 direction text not null check(direction in ('expense','income')), match_text text not null check(length(match_text) between 1 and 2000),
 category text not null, created_at timestamptz not null default now(), unique(user_id,direction,match_text),
 check((direction='expense' and category in ('อาหาร','เดินทาง','ช้อปปิ้ง','บิล','สุขภาพ','บันเทิง','การศึกษา','ที่อยู่อาศัย','อื่น ๆ'))
 or (direction='income' and category in ('เงินเดือน','โบนัส','ฟรีแลนซ์','ขายของ','ดอกเบี้ย/เงินปันผล','อื่น ๆ')))
);
alter table public.category_rules enable row level security;
create policy rules_read_own on public.category_rules for select to authenticated using(user_id=auth.uid());
revoke all on public.category_rules from public,anon,authenticated;
grant select on public.category_rules to authenticated,service_role;
create function public.category_match_text(p_row jsonb,p_direction text) returns text
language sql immutable set search_path='' as $$
 select lower(btrim(regexp_replace(coalesce(nullif(p_row->'statement_origin'->>'description',''),
 case when p_direction='expense' then p_row->>'merchant_name' else null end,''),'[[:space:]]+',' ','g')))
$$;
revoke all on function public.category_match_text(jsonb,text) from public,anon,authenticated;
create function public.bulk_categorize(p_direction text,p_ids uuid[],p_category text,p_remember boolean default false)
returns integer language plpgsql security definer set search_path='' as $$
declare record_id uuid; row_data jsonb; matching text; n integer:=0;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if p_direction is null or p_direction not in ('expense','income') or p_ids is null or cardinality(p_ids) not between 1 and 500
 or p_category is null or (p_direction='expense' and p_category not in ('อาหาร','เดินทาง','ช้อปปิ้ง','บิล','สุขภาพ','บันเทิง','การศึกษา','ที่อยู่อาศัย','อื่น ๆ'))
 or (p_direction='income' and p_category not in ('เงินเดือน','โบนัส','ฟรีแลนซ์','ขายของ','ดอกเบี้ย/เงินปันผล','อื่น ๆ')) then raise exception 'invalid_batch'; end if;
 -- Stable lock order. Any failure rolls back annotations and rules together.
 for record_id in select distinct unnest(p_ids) order by 1 loop
  row_data:=public.owned_transaction(p_direction,record_id);
  if exists(select 1 from public.transaction_annotations where user_id=auth.uid() and
    ((p_direction='expense' and expense_id=record_id) or (p_direction='income' and income_id=record_id)) and kind<>'normal')
    or (p_direction='expense' and row_data->>'status'='cancelled') then raise exception 'batch_linked_or_cancelled'; end if;
  if p_direction='expense' then
   insert into public.transaction_annotations(user_id,expense_id,analysis_category) values(auth.uid(),record_id,p_category)
   on conflict(expense_id) do update set analysis_category=excluded.analysis_category;
  else
   insert into public.transaction_annotations(user_id,income_id,analysis_category) values(auth.uid(),record_id,p_category)
   on conflict(income_id) do update set analysis_category=excluded.analysis_category;
  end if;
  if p_remember then
   matching:=public.category_match_text(row_data,p_direction);
   if matching='' or length(matching)>2000 then raise exception 'missing_rule_identity'; end if;
   insert into public.category_rules(user_id,direction,match_text,category) values(auth.uid(),p_direction,matching,p_category)
   on conflict(user_id,direction,match_text) do update set category=excluded.category;
  end if;
  n:=n+1;
 end loop;
 return n;
end; $$;
revoke all on function public.bulk_categorize(text,uuid[],text,boolean) from public,anon;
grant execute on function public.bulk_categorize(text,uuid[],text,boolean) to authenticated;
create function public.remove_category_rule(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.category_rules where id=p_id and user_id=auth.uid();
 if not found then raise exception 'rule_not_found'; end if;
end; $$;
revoke all on function public.remove_category_rule(uuid) from public,anon;
grant execute on function public.remove_category_rule(uuid) to authenticated;
create function public.apply_statement_category_rule() returns trigger language plpgsql security definer set search_path='' as $$
declare row_direction text; chosen text;
begin
 if new.source<>'import_scb' then return new; end if;
 row_direction:=case when tg_table_name='expenses' then 'expense' else 'income' end;
 select category into chosen from public.category_rules where user_id=new.user_id and direction=row_direction
 and match_text=public.category_match_text(to_jsonb(new),row_direction);
 if chosen is not null then
  if row_direction='expense' then
   insert into public.transaction_annotations(user_id,expense_id,analysis_category) values(new.user_id,new.id,chosen) on conflict(expense_id) do nothing;
  else
   insert into public.transaction_annotations(user_id,income_id,analysis_category) values(new.user_id,new.id,chosen) on conflict(income_id) do nothing;
  end if;
 end if;
 return new;
end; $$;
revoke all on function public.apply_statement_category_rule() from public,anon,authenticated;
create trigger apply_expense_category_rule after insert on public.expenses for each row execute function public.apply_statement_category_rule();
create trigger apply_income_category_rule after insert on public.incomes for each row execute function public.apply_statement_category_rule();
notify pgrst,'reload schema';
commit;
