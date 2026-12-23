-- Where Safe-to-Spend takes the current balance from: the amount the user types in (manual) or the total of
-- their accounts (accounts). Apply after 044. Safe to re-run. The web app keeps working before this runs:
-- it behaves as manual and says this migration is needed when the user tries to switch.
begin;

alter table public.financial_settings add column if not exists balance_source text not null default 'manual';
alter table public.financial_settings drop constraint if exists financial_settings_balance_source_check;
alter table public.financial_settings add constraint financial_settings_balance_source_check
  check (balance_source in ('manual','accounts'));
-- The owner can already update financial_settings (006/007 policies), so there is no RPC here. The typed
-- current_balance and balance_as_of are left untouched when switching, so the user can switch back.

notify pgrst,'reload schema';
commit;
