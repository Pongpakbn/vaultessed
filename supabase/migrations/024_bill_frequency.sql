-- 024_bill_frequency.sql
--
-- RUN BEFORE deploying the app version that writes frequency/due_month;
-- older builds never touch the columns and every existing bill stays
-- monthly, so applying early is safe.
--
-- Bills could only repeat monthly. frequency adds weekly and yearly:
--   monthly  due_day = day of month 1–31 (clamped to short months)
--   weekly   due_day = weekday 1 (Monday) … 7 (Sunday)
--   yearly   due_month 1–12 + due_day (Feb 29 → Feb 28 in common years)
-- The date math lives in src/lib/finance-calc.ts (occurrencesFrom).
-- Idempotent.

alter table public.recurring_bills
  add column if not exists frequency text not null default 'monthly',
  add column if not exists due_month smallint;

alter table public.recurring_bills
  drop constraint if exists recurring_bills_frequency_check;
alter table public.recurring_bills
  add constraint recurring_bills_frequency_check check (
    frequency in ('monthly', 'weekly', 'yearly')
    and (frequency <> 'weekly' or due_day between 1 and 7)
    and (frequency <> 'yearly' or due_month between 1 and 12)
    and (frequency = 'yearly' or due_month is null)
  );
