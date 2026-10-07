-- 020_drop_profile_balance_currency.sql
--
-- RUN ONLY AFTER the app version that no longer reads or writes these
-- columns is deployed. Older builds select and update them from the
-- settings page and would fail once they are gone.
--
-- profiles.starting_balance was never read by any calculation (the real
-- balance lives in financial_settings.current_balance), and
-- profiles.currency changed nothing: the app is baht-only. Both made
-- the settings page promise things it did not do. Dropping a column
-- also drops its column grants from 015. Idempotent.

alter table public.profiles drop column if exists starting_balance;
alter table public.profiles drop column if exists currency;
