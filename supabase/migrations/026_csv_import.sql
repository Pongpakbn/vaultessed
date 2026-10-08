-- 026_csv_import.sql
--
-- RUN BEFORE deploying the app version with /expenses/import; it only
-- adds a source value, a table, two nullable columns and a function, so
-- older builds keep working. Idempotent.
--
-- A CSV import (a bank statement, a spreadsheet) lands as one
-- import_batches row plus its expenses, written by import_expenses in a
-- single transaction: a failure part way stores nothing. Undo deletes
-- the batch and the cascade removes its expenses.
--
-- import_hash fingerprints a row by date, amount, description and its
-- occurrence index within the file (computed in the browser). The
-- unique index makes importing the same file twice a no-op while two
-- identical purchases on one day still both import.
--
-- The batch FK is (import_batch_id, user_id): an expense can only join
-- a batch of its own owner, so one user's undo can never cascade into
-- another user's rows.

alter table public.expenses drop constraint if exists expenses_source_check;

alter table public.expenses
  add constraint expenses_source_check
  check (source in (
    'web',
    'discord_text',
    'discord_receipt',
    'line_text',
    'line_receipt',
    'import_csv'
  ));

create table if not exists public.import_batches (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  file_name  text not null check (char_length(file_name) between 1 and 200),
  row_count  integer not null default 0 check (row_count >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists import_batches_user_created_idx
  on public.import_batches (user_id, created_at desc);

-- Batches are written only by import_expenses (security definer), so
-- the owner gets read and delete (= undo) and nothing else.
alter table public.import_batches enable row level security;

revoke all on table public.import_batches from anon, authenticated;
grant select, delete on table public.import_batches to authenticated;

drop policy if exists import_batches_select_own on public.import_batches;
create policy import_batches_select_own on public.import_batches
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists import_batches_delete_own on public.import_batches;
create policy import_batches_delete_own on public.import_batches
  for delete to authenticated
  using (auth.uid() = user_id);

alter table public.expenses
  add column if not exists import_batch_id uuid,
  add column if not exists import_hash text;

alter table public.expenses
  drop constraint if exists expenses_import_batch_fkey;
alter table public.expenses
  add constraint expenses_import_batch_fkey
  foreign key (import_batch_id, user_id)
  references public.import_batches (id, user_id)
  on delete cascade;

create index if not exists expenses_import_batch_id_idx
  on public.expenses (import_batch_id)
  where import_batch_id is not null;

create unique index if not exists expenses_user_import_hash_key
  on public.expenses (user_id, import_hash)
  where import_hash is not null;

-- p_rows: [{ "expense_date": "YYYY-MM-DD", "amount": 120.5,
--            "merchant_name": "...", "category": "...",
--            "import_hash": "<sha256 hex>" }, ...]
-- Returns { batch_id, inserted, skipped }; batch_id is null when every
-- row was already imported (no empty batch is kept).
--
-- SECURITY DEFINER so batches need no insert/update policy and their
-- row_count cannot be forged; every row is written as auth.uid().
create or replace function public.import_expenses(
  p_file_name text,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  total integer;
  inserted integer;
  new_batch_id uuid;
  today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'invalid_rows';
  end if;
  total := jsonb_array_length(p_rows);
  if total = 0 or total > 2000 then
    raise exception 'invalid_row_count';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as r(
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
    from jsonb_to_recordset(p_rows) as r(
      expense_date date, amount numeric, merchant_name text,
      category text, import_hash text
    )
    on conflict (user_id, import_hash) where import_hash is not null
      do nothing
    returning 1
  )
  select count(*) into inserted from written;

  if inserted = 0 then
    delete from public.import_batches where id = new_batch_id;
    new_batch_id := null;
  else
    update public.import_batches
      set row_count = inserted
      where id = new_batch_id;
  end if;

  return jsonb_build_object(
    'batch_id', new_batch_id,
    'inserted', inserted,
    'skipped', total - inserted
  );
end;
$$;

revoke execute on function public.import_expenses(text, jsonb)
  from public, anon;
grant execute on function public.import_expenses(text, jsonb)
  to authenticated;
