-- Read-only verification after applying migration 031.
-- Returns schema metadata and aggregate counts, not transaction details.

-- Expected: two rows, both with data_type = jsonb.
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name in ('expenses', 'incomes')
  and column_name = 'statement_origin'
order by table_name;

-- Expected: both named triggers with enabled = true.
select c.relname as table_name, t.tgname as trigger_name,
  t.tgenabled <> 'D' as enabled
from pg_catalog.pg_trigger t
join pg_catalog.pg_class c on c.oid = t.tgrelid
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and t.tgname in ('expenses_statement_read_only', 'incomes_statement_read_only')
  and not t.tgisinternal
order by c.relname;

-- Expected: the definition includes 'import_scb' (after migration 048, the pattern import_[a-z]{2,12} that covers it).
select pg_catalog.pg_get_constraintdef(con.oid) as source_constraint
from pg_catalog.pg_constraint con
where con.conrelid = 'public.expenses'::regclass
  and con.conname = 'expenses_source_check';

-- Expected: missing_origin = 0 for both tables. Counts may all be zero.
select 'expenses' as table_name,
  count(*) filter (where source = 'import_scb') as statement_rows,
  count(*) filter (where source = 'import_scb' and statement_origin is null) as missing_origin
from public.expenses
union all
select 'incomes',
  count(*) filter (where source = 'import_scb'),
  count(*) filter (where source = 'import_scb' and statement_origin is null)
from public.incomes;
