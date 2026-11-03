-- Apply before deploying the statement importer with provenance.
-- Adds nullable metadata and an immutable source; ordinary records keep working.
begin;

alter table public.expenses add column if not exists statement_origin jsonb;
alter table public.incomes add column if not exists statement_origin jsonb;
alter table public.expenses drop constraint if exists expenses_source_check;
alter table public.expenses add constraint expenses_source_check check (source in (
  'web', 'discord_text', 'discord_receipt', 'line_text', 'line_receipt', 'import_csv', 'import_scb'
));

-- Earlier versions used deterministic version-5 IDs plus this exact note prefix.
-- Preserve those records, marking the limited provenance honestly as legacy.
update public.expenses set source = 'import_scb', statement_origin = jsonb_build_object(
  'version', 1, 'bank', 'SCB', 'legacy', true, 'date', expense_date,
  'amount', amount, 'direction', 'expense', 'description', merchant_name
) where source = 'web' and statement_origin is null
  and substring(id::text, 15, 1) = '5' and note like 'SCB Statement · %';
update public.incomes set source = 'import_scb', statement_origin = jsonb_build_object(
  'version', 1, 'bank', 'SCB', 'legacy', true, 'date', income_date,
  'amount', amount, 'direction', 'income',
  'description', regexp_replace(note, '^SCB Statement · ', '')
) where source = 'web' and statement_origin is null
  and substring(id::text, 15, 1) = '5' and note like 'SCB Statement · %';

create or replace function public.guard_statement_record()
returns trigger language plpgsql set search_path = '' as $$
declare
  origin jsonb := new.statement_origin;
  expected_direction text := case when tg_table_name = 'expenses' then 'expense' else 'income' end;
  expected_date text := case when tg_table_name = 'expenses'
    then to_jsonb(new)->>'expense_date' else to_jsonb(new)->>'income_date' end;
begin
  if tg_op = 'UPDATE' and (
    old.source = 'import_scb' or old.statement_origin is not null
    or new.source = 'import_scb' or new.statement_origin is not null
  ) then
    if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      raise exception 'statement_read_only' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.source = 'import_scb' then
    if jsonb_typeof(origin) is distinct from 'object'
      or origin->>'version' is distinct from '1'
      or origin->>'bank' is distinct from 'SCB'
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
drop trigger if exists expenses_statement_read_only on public.expenses;
create trigger expenses_statement_read_only before insert or update on public.expenses
  for each row execute function public.guard_statement_record();
drop trigger if exists incomes_statement_read_only on public.incomes;
create trigger incomes_statement_read_only before insert or update on public.incomes
  for each row execute function public.guard_statement_record();

commit;
