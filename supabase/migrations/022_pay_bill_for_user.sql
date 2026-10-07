-- 022_pay_bill_for_user.sql
--
-- RUN BEFORE deploying the app version with the LINE "บันทึกจ่าย"
-- button. The web keeps calling pay_recurring_bill with the same
-- arguments and result, so applying early is safe.
--
-- The LINE webhook runs on the service-role connection, where
-- auth.uid() is null, so pay_recurring_bill (017) could never find the
-- bill. The payment logic moves into pay_recurring_bill_for_user, which
-- takes the user id and the recording channel explicitly and is
-- executable by service_role only (the webhook resolves the user from
-- the verified LINE link first). pay_recurring_bill becomes a wrapper
-- that passes auth.uid() and 'web'. Idempotent.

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
    source, status, note
  )
  values (
    bill.user_id, bill.amount, bill.name,
    (now() at time zone 'Asia/Bangkok')::date, bill.category,
    p_source, 'confirmed', 'จ่ายบิลประจำ งวด ' || p_due_date::text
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

-- SECURITY DEFINER so it may call the service-only function above; the
-- user id still comes only from the caller's JWT.
create or replace function public.pay_recurring_bill(
  p_bill_id uuid,
  p_due_date date
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.pay_recurring_bill_for_user(auth.uid(), p_bill_id, p_due_date, 'web');
end;
$$;

revoke execute on function public.pay_recurring_bill(uuid, date)
  from public, anon;
grant execute on function public.pay_recurring_bill(uuid, date)
  to authenticated;
