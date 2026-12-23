-- Allow savings and investment account kinds (off-budget accounts excluded from Safe-to-Spend
-- liquid cash, included in Net Worth assets). Apply after 041. Safe to re-run.
begin;

alter table public.financial_accounts drop constraint if exists financial_accounts_kind_check;
alter table public.financial_accounts add constraint financial_accounts_kind_check
  check (kind in ('bank','cash','credit_card','ewallet','savings','investment','other'));

commit;
