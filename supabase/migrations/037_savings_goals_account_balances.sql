-- Savings goals and per-account opening balances. Apply after 036.
-- Safe to re-run. The web app keeps working before this runs: accounts show monthly movement only
-- and the goals page explains that this migration is required.
begin;

-- 1. Opening balance per account -------------------------------------------------------------
-- The balance at the END of opening_balance_date (Bangkok calendar day). The app adds tagged
-- incomes, subtracts tagged confirmed expenses and applies transfers dated AFTER that day.
-- Negative values are allowed (credit cards, overdrafts). Both columns are set or both are null.
alter table public.financial_accounts add column if not exists opening_balance numeric(12,2);
alter table public.financial_accounts add column if not exists opening_balance_date date;
alter table public.financial_accounts drop constraint if exists financial_accounts_opening_balance_check;
alter table public.financial_accounts add constraint financial_accounts_opening_balance_check check (
  (opening_balance is null and opening_balance_date is null)
  or (opening_balance is not null and opening_balance_date is not null
      and opening_balance between -10000000 and 10000000
      and opening_balance_date between date '2000-01-01' and date '2200-12-31')
);
-- 033 granted select,insert,update on financial_accounts with an owner-only policy, so the owner can
-- already set these columns. Nothing else changes for that table.

-- 2. Savings goals -----------------------------------------------------------------------------
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  target_amount numeric(12,2) not null check (target_amount > 0 and target_amount <= 100000000),
  -- Money already put aside for this goal, kept by the user (no bank link). May exceed the target.
  saved_amount numeric(12,2) not null default 0 check (saved_amount >= 0 and saved_amount <= 100000000),
  target_date date check (target_date between date '2000-01-01' and date '2200-12-31'),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists savings_goals_name_idx on public.savings_goals(user_id, lower(btrim(name)));
create index if not exists savings_goals_owner_idx on public.savings_goals(user_id, is_archived, created_at);

create or replace function public.touch_savings_goal()
returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists savings_goals_touch on public.savings_goals;
create trigger savings_goals_touch before update on public.savings_goals
  for each row execute function public.touch_savings_goal();

alter table public.savings_goals enable row level security;
revoke all on public.savings_goals from public, anon, authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;
grant select on public.savings_goals to service_role;
drop policy if exists savings_goals_own on public.savings_goals;
create policy savings_goals_own on public.savings_goals to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
