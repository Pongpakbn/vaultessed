-- 025_bill_payment_history.sql
--
-- RUN BEFORE deploying the app version with the bill payment history;
-- older builds never read the column, so applying early is safe.
--
-- A bill payment was only recognisable by its note ("จ่ายบิลประจำ งวด
-- <date>"). expenses.recurring_bill_id now links the payment to its
-- bill: the pay function sets it, earlier payments are backfilled by
-- note + bill name (only where the name is unique among the user's
-- bills, so nothing is linked to the wrong bill), and deleting a bill
-- keeps its payments as plain expenses. Idempotent.

alter table public.expenses
  add column if not exists recurring_bill_id uuid
    references public.recurring_bills (id) on delete set null;

create index if not exists expenses_recurring_bill_id_idx
  on public.expenses (recurring_bill_id)
  where recurring_bill_id is not null;

update public.expenses e
  set recurring_bill_id = b.id
  from public.recurring_bills b
  where e.recurring_bill_id is null
    and e.user_id = b.user_id
    and e.merchant_name = b.name
    and e.note like 'จ่ายบิลประจำ งวด %'
    and not exists (
      select 1 from public.recurring_bills other
      where other.user_id = b.user_id
        and other.name = b.name
        and other.id <> b.id
    );

create or replace function public.pay_recurring_bill_for_user(
  p_user_id uuid,
  p_bill_id uuid,
  p_due_date date,
  p_source text
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.recurring_bills;
  paid public.expenses;
begin
  if p_user_id is null then
    raise exception 'bill_not_found';
  end if;

  select * into bill
    from public.recurring_bills
    where id = p_bill_id and user_id = p_user_id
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
    source, status, note, recurring_bill_id
  )
  values (
    bill.user_id, bill.amount, bill.name,
    (now() at time zone 'Asia/Bangkok')::date, bill.category,
    p_source, 'confirmed', 'จ่ายบิลประจำ งวด ' || p_due_date::text, bill.id
  )
  returning * into paid;

  update public.recurring_bills
    set last_paid_due_date = p_due_date
    where id = bill.id;

  return paid;
end;
$$;

revoke execute on function public.pay_recurring_bill_for_user(uuid, uuid, date, text)
  from public, anon, authenticated;
grant execute on function public.pay_recurring_bill_for_user(uuid, uuid, date, text)
  to service_role;
