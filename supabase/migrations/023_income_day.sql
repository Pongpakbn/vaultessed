-- 023_income_day.sql
--
-- RUN BEFORE deploying the app version whose finance settings form
-- writes income_day; older builds never touch the column, and the
-- snapshot reads a missing value as "no monthly payday", so applying
-- early is safe.
--
-- next_income_date was a fixed date the user had to retype after every
-- payday. income_day is a monthly payday (1–31, clamped to the month
-- length like bill due days); when set, the next income date is derived
-- from it and moves on by itself (src/lib/finance-calc.ts
-- nextPaydayISO). next_income_date stays for one-off incomes.
-- Idempotent.

alter table public.financial_settings
  add column if not exists income_day smallint
    check (income_day between 1 and 31);
