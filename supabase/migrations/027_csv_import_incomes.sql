-- 027_csv_import_incomes.sql
--
-- RUN BEFORE deploying the app version that imports incomes from CSV;
-- it only adds two nullable columns, two indexes, a foreign key and a
-- function, so older builds keep working. Idempotent.
--
-- A CSV import now writes the file's deposits as incomes next to its
-- withdrawals as expenses, both in one import_batches row written by
-- import_transactions in a single transaction. Undo deletes the batch
-- and the cascade removes its expenses and its incomes.
--
-- import_expenses (026) stays until the new build is live: the deployed
-- code still calls it. 028 drops it afterwards.
--
-- As for expenses, the batch FK is (import_batch_id, user_id), so an
-- income can only join a batch of its own owner. incomes.user_id
-- references profiles.id, which is the auth user id the batch holds.

alter table public.incomes
  add column if not exists import_batch_id uuid,
  add column if not exists import_hash text;

alter table public.incomes
  drop constraint if exists incomes_import_batch_fkey;
alter table public.incomes
  add constraint incomes_import_batch_fkey
  foreign key (import_batch_id, user_id)
  references public.import_batches (id, user_id)
  on delete cascade;

create index if not exists incomes_import_batch_id_idx
  on public.incomes (import_batch_id)
  where import_batch_id is not null;

create unique index if not exists incomes_user_import_hash_key
  on public.incomes (user_id, import_hash)
  where import_hash is not null;

-- p_expenses: [{ "expense_date": "YYYY-MM-DD", "amount": 120.5,
--                "merchant_name": "...", "category": "...",
--                "import_hash": "<sha256 hex>" }, ...]
-- p_incomes:  [{ "income_date": "YYYY-MM-DD", "amount": 15000,
--                "income_type": "...", "note": "...",
--                "import_hash": "<sha256 hex>" }, ...]
-- Either array may be empty, not both. Returns { batch_id,
-- expenses_inserted, incomes_inserted, skipped }; batch_id is null when
-- every row was already imported (no empty batch is kept).
--
-- SECURITY DEFINER so batches need no insert/update policy and their
-- row_count cannot be forged; every row is written as auth.uid().
create or replace function public.import_transactions(
  p_file_name text,
  p_expenses jsonb,
  p_incomes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  total integer;
  expenses_inserted integer;
  incomes_inserted integer;
  new_batch_id uuid;
  today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if jsonb_typeof(p_expenses) is distinct from 'array'
     or jsonb_typeof(p_incomes) is distinct from 'array' then
    raise exception 'invalid_rows';
  end if;
  total := jsonb_array_length(p_expenses) + jsonb_array_length(p_incomes);
  if total = 0 or total > 2000 then
    raise exception 'invalid_row_count';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_expenses) as r(
      expense_date date, amount numeric, merchant_name text,
      category text, import_hash text
    )
    where r.expense_date is null
       or r.expense_date < date '2000-01-01'
       or r.expense_date > today + 1
       or r.amount is null
       or r.amount <= 0
       or r.amount > 10000000
       or r.amount <> round(r.amount, 2)
       or char_length(coalesce(r.merchant_name, '')) > 100
       or char_length(btrim(coalesce(r.category, ''))) = 0
       or char_length(r.category) > 50
       or r.import_hash is null
       or r.import_hash !~ '^[0-9a-f]{64}$'
  ) or exists (
    select 1
    from jsonb_to_recordset(p_incomes) as r(
      income_date date, amount numeric, income_type text,
      note text, import_hash text
    )
    where r.income_date is null
       or r.income_date < date '2000-01-01'
       or r.income_date > today + 1
       or r.amount is null
       or r.amount <= 0
       or r.amount > 10000000
       or r.amount <> round(r.amount, 2)
       or char_length(btrim(coalesce(r.income_type, ''))) = 0
       or char_length(r.income_type) > 50
       or char_length(coalesce(r.note, '')) > 200
       or r.import_hash is null
       or r.import_hash !~ '^[0-9a-f]{64}$'
  ) then
    raise exception 'invalid_row';
  end if;

  insert into public.import_batches (user_id, file_name)
    values (uid, left(coalesce(nullif(btrim(p_file_name), ''), 'import.csv'), 200))
    returning id into new_batch_id;

  with written as (
    insert into public.expenses (
      user_id, amount, merchant_name, expense_date, category,
      source, status, import_batch_id, import_hash
    )
    select
      uid, r.amount, nullif(btrim(r.merchant_name), ''), r.expense_date,
      btrim(r.category), 'import_csv', 'confirmed', new_batch_id,
      r.import_hash
    from jsonb_to_recordset(p_expenses) as r(
      expense_date date, amount numeric, merchant_name text,
      category text, import_hash text
    )
    on conflict (user_id, import_hash) where import_hash is not null
      do nothing
    returning 1
  )
  select count(*) into expenses_inserted from written;

  with written as (
    insert into public.incomes (
      user_id, amount, income_date, income_type, source, note,
      import_batch_id, import_hash
    )
    select
      uid, r.amount, r.income_date, btrim(r.income_type), 'import_csv',
      nullif(btrim(r.note), ''), new_batch_id, r.import_hash
    from jsonb_to_recordset(p_incomes) as r(
      income_date date, amount numeric, income_type text,
      note text, import_hash text
    )
    on conflict (user_id, import_hash) where import_hash is not null
      do nothing
    returning 1
  )
  select count(*) into incomes_inserted from written;

  if expenses_inserted + incomes_inserted = 0 then
    delete from public.import_batches where id = new_batch_id;
    new_batch_id := null;
  else
    update public.import_batches
      set row_count = expenses_inserted + incomes_inserted
      where id = new_batch_id;
  end if;

  return jsonb_build_object(
    'batch_id', new_batch_id,
    'expenses_inserted', expenses_inserted,
    'incomes_inserted', incomes_inserted,
    'skipped', total - expenses_inserted - incomes_inserted
  );
end;
$$;

revoke execute on function public.import_transactions(text, jsonb, jsonb)
  from public, anon;
grant execute on function public.import_transactions(text, jsonb, jsonb)
  to authenticated;
