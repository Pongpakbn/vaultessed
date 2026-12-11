-- Statements from more than one bank. Apply after 047. Safe to re-run.
-- Until now only SCB was read, and 'import_scb' was written into the checks and triggers by name. This lets
-- a statement row come from any bank whose source is 'import_<bank>' (lowercase letters), so adding a bank
-- needs a parser in the web app and no new migration. 'import_csv' is not a statement and stays as it was.
-- SCB rows, ids and notes are unchanged. The web app keeps working before this runs (SCB is all it can save).
begin;

-- 1. Expense sources. Incomes have no source check.
alter table public.expenses drop constraint if exists expenses_source_check;
alter table public.expenses add constraint expenses_source_check check (
  source in ('web', 'discord_text', 'discord_receipt', 'chat_text', 'chat_receipt', 'import_csv')
  or source ~ '^import_[a-z]{2,12}$'
);

-- 2. The read-only guard on statement rows, for every statement source. The origin's bank must be the
--    source's bank in capitals (import_scb -> SCB), so a row cannot claim a different bank than its source.
create or replace function public.guard_statement_record()
returns trigger language plpgsql set search_path = '' as $$
declare
  origin jsonb := new.statement_origin;
  expected_direction text := case when tg_table_name = 'expenses' then 'expense' else 'income' end;
  expected_date text := case when tg_table_name = 'expenses'
    then to_jsonb(new)->>'expense_date' else to_jsonb(new)->>'income_date' end;
  new_is_statement boolean := (left(new.source, 7) = 'import_' and new.source <> 'import_csv');
begin
  if tg_op = 'UPDATE' and (
    (left(old.source, 7) = 'import_' and old.source <> 'import_csv') or old.statement_origin is not null
    or new_is_statement or new.statement_origin is not null
  ) then
    if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      raise exception 'statement_read_only' using errcode = '23514';
    end if;
    return new;
  end if;
  if new_is_statement then
    if jsonb_typeof(origin) is distinct from 'object'
      or origin->>'version' is distinct from '1'
      or origin->>'bank' is distinct from upper(substring(new.source from 8))
      or origin ? 'legacy'
      or coalesce(origin->>'fingerprint', '') !~ '^[a-f0-9]{64}$'
      or coalesce(origin->>'row_key', '') !~ '^[0-9]+:[0-9]+$'
      or jsonb_typeof(origin->'page') is distinct from 'number'
      or (origin->>'page')::numeric not between 1 and 100
      or (origin->>'page')::numeric <> trunc((origin->>'page')::numeric)
      or split_part(origin->>'row_key', ':', 1) <> origin->>'page'
      or origin->>'direction' is distinct from expected_direction
      or origin->>'date' is distinct from expected_date
      or jsonb_typeof(origin->'amount') is distinct from 'number'
      or (origin->>'amount')::numeric is distinct from new.amount
      or jsonb_typeof(origin->'description') is distinct from 'string'
      or length(origin->>'description') not between 1 and 10000
      or jsonb_typeof(origin->'raw_text') is distinct from 'string'
      or length(origin->>'raw_text') not between 1 and 20000
      or (origin->'balance' is distinct from 'null'::jsonb and jsonb_typeof(origin->'balance') is distinct from 'number')
    then
      raise exception 'invalid_statement_origin' using errcode = '23514';
    end if;
  elsif origin is not null then
    raise exception 'invalid_statement_source' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_statement_record() from public;

-- 3. Saved category rules apply to every statement source, not only SCB.
create or replace function public.apply_statement_category_rule() returns trigger language plpgsql security definer set search_path='' as $$
declare row_direction text; chosen text;
begin
 if left(new.source,7)<>'import_' or new.source='import_csv' then return new; end if;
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

notify pgrst,'reload schema';
commit;
