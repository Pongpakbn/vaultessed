-- 029_drop_csv_import.sql
--
-- RUN AFTER the app version without CSV import is live (commit
-- "remove CSV import"): the previous build calls import_transactions
-- and reads import_batch_id / import_hash, and dropping them first
-- breaks it. Idempotent.
--
-- Removes everything 026 and 027 added for the importer: the function,
-- the import_batches table, and the batch and hash columns with their
-- indexes and foreign keys on expenses and incomes.
--
-- Rows already imported stay. They keep source = 'import_csv', so that
-- value stays allowed by expenses_source_check and the incomes source
-- is untouched; only the batch link and the dedupe hash are lost. That
-- means a batch can no longer be undone as a unit.
--
-- DESTRUCTIVE: import_batches rows (file names, row counts) are deleted
-- and the hashes cannot be recomputed. Back up first if either matters.

drop function if exists public.import_transactions(text, jsonb, jsonb);

-- Foreign keys first, so import_batches can go without a cascade.
alter table public.expenses
  drop constraint if exists expenses_import_batch_fkey;
alter table public.incomes
  drop constraint if exists incomes_import_batch_fkey;

drop index if exists public.expenses_import_batch_id_idx;
drop index if exists public.expenses_user_import_hash_key;
drop index if exists public.incomes_import_batch_id_idx;
drop index if exists public.incomes_user_import_hash_key;

alter table public.expenses
  drop column if exists import_batch_id,
  drop column if exists import_hash;
alter table public.incomes
  drop column if exists import_batch_id,
  drop column if exists import_hash;

-- Its policies and index go with the table.
drop table if exists public.import_batches;
