-- 028_drop_import_expenses.sql
--
-- RUN AFTER the app version that calls import_transactions (027) is
-- deployed. Until then the live build still imports through
-- import_expenses, and dropping it first breaks CSV import. Idempotent.
--
-- import_transactions writes expenses and incomes in one batch and
-- replaces import_expenses entirely; no app code calls the old one.

drop function if exists public.import_expenses(text, jsonb);
