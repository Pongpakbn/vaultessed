-- 017_live_balance_and_bill_payments.sql
--
-- Safe to Spend used to read current_balance as if it were always
-- current: recording an expense never lowered it. The balance is now a
-- statement made at a point in time (balance_as_of); the app adds the
-- incomes and subtracts the confirmed expenses recorded after it.
-- Existing rows take updated_at, the moment the user last saved it.
--
-- Once expenses lower the balance, a bill the user already paid must
-- stop counting as upcoming, or it is subtracted twice.
-- recurring_bills.last_paid_due_date marks the newest paid occurrence;
-- pay_recurring_bill records the payment as an expense and advances
-- that marker in one transaction.
--
-- current_balance may now be negative (an overdrawn account, or more
-- spent than the last stated balance).
--
-- Additive only: older app builds keep working. Idempotent.

alter table public.financial_settings
  add column if not exists balance_as_of timestamptz;

update public.financial_settings
  set balance_as_of = updated_at
  where balance_as_of is null;

alter table public.financial_settings
  alter column balance_as_of set default now(),
  alter column balance_as_of set not null;

alter table public.financial_settings
  drop constraint if exists financial_settings_current_balance_check;

alter table public.recurring_bills
  add column if not exists last_paid_due_date date;

-- SECURITY INVOKER: runs as the signed-in user, so RLS on both tables
-- still applies; the explicit auth.uid() filter makes a foreign bill
-- id indistinguishable from a missing one. Paying the same or an
-- earlier occurrence again raises 'already_paid' instead of recording
-- a second expense.
create or replace function public.pay_recurring_bill(
  p_bill_id uuid,
  p_due_date date
)
returns public.expenses
language plpgsql
security invoker
set search_path = ''
as $$
declare
  bill public.recurring_bills;
  paid public.expenses;
begin
  select * into bill
    from public.recurring_bills
    where id = p_bill_id and user_id = auth.uid()
    for update;
  if not found then
    raise exception 'bill_not_found';
  end if;
  if bill.last_paid_due_date is not null
     and bill.last_paid_due_date >= p_due_date then
    raise exception 'already_paid';
  end if;

  insert into public.expenses (
    user_id, amount, merchant_name, expense_date, category,
    source, status, note
  )
  values (
    bill.user_id, bill.amount, bill.name,
    (now() at time zone 'Asia/Bangkok')::date, bill.category,
    'web', 'confirmed', 'จ่ายบิลประจำ งวด ' || p_due_date::text
  )
  returning * into paid;

  update public.recurring_bills
    set last_paid_due_date = p_due_date
    where id = bill.id;

  return paid;
end;
$$;

revoke execute on function public.pay_recurring_bill(uuid, date)
  from public, anon;
grant execute on function public.pay_recurring_bill(uuid, date)
  to authenticated;
