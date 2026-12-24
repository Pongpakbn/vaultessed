-- A bill's paid occurrences come from its payments, not from one paid-through date. Apply after 052. Safe to re-run.
-- Nothing is deleted. last_paid_due_date and payment_legacy_floor stay as they are, so the web app works before and after this runs.
-- After this runs, an occurrence whose payment was removed earlier can show as unpaid again:
-- the second query in supabase/verify/053_bill_paid_periods.sql lists them.
begin;

-- 1. The period a due date belongs to: its calendar month, year, or Monday-to-Sunday week ----------------
create or replace function public.bill_period(p_frequency text,p_due_date date,out covers_from date,out covers_to date)
language sql immutable set search_path='' as $$
  select date_trunc(p.unit,p_due_date::timestamp)::date,
    (date_trunc(p.unit,p_due_date::timestamp)+('1 '||p.unit)::interval-interval '1 day')::date
  from (select case p_frequency when 'weekly' then 'week' when 'yearly' then 'year' else 'month' end as unit) p;
$$;
revoke all on function public.bill_period(text,date) from public,anon,authenticated;

-- 2. Columns, filled once ---------------------------------------------------------------------------------
-- covers_from/covers_to: the period a payment settles. Kept on the payment, because the bill's schedule can change later.
-- settled_through: every due date up to this day counts as settled without a payment row (history from before the ledger).
do $$
declare first_run boolean := not exists(select 1 from information_schema.columns
  where table_schema='public' and table_name='recurring_bills' and column_name='settled_through');
begin
  alter table public.bill_payments add column if not exists covers_from date;
  alter table public.bill_payments add column if not exists covers_to date;
  alter table public.recurring_bills add column if not exists settled_through date;
  -- On a second run this would also settle unpaid occurrences from before a bill's first payment.
  if not first_run then return; end if;

  -- The transfer guard would reject an old card payment whose bill is no longer linked to the card. The links do not change here.
  alter table public.bill_payments disable trigger user;
  update public.bill_payments bp set covers_from=period.covers_from, covers_to=period.covers_to
  from public.bill_payments paid
    join public.recurring_bills b on b.id=paid.bill_id
    cross join lateral public.bill_period(b.frequency,paid.due_date) period
  where paid.id=bp.id;
  alter table public.bill_payments enable trigger user;

  -- What shows as paid from before the first recorded payment stays paid.
  update public.recurring_bills b set settled_through=greatest(
    (select period.covers_to from public.bill_period(b.frequency,b.payment_legacy_floor) period),
    (select min(p.covers_from)-1 from public.bill_payments p where p.bill_id=b.id))
  where b.last_paid_due_date is not null;
end $$;
alter table public.bill_payments alter column covers_from set not null;
alter table public.bill_payments alter column covers_to set not null;

-- 3. Paying a bill ----------------------------------------------------------------------------------------
-- Same as 047 except: "already paid" looks at the period of each payment, so an occurrence that became unpaid can be paid again.
create or replace function public.record_bill_payment_for_user(
  p_user_id uuid,p_bill_id uuid,p_due_date date,p_source text,
  p_amount numeric default null,p_paid_on date default null,p_expense_id uuid default null
)
returns public.expenses language plpgsql security definer set search_path='' as $$
declare
  bill public.recurring_bills;
  paid public.expenses;
  actual_amount numeric;
  actual_date date;
  period record;
begin
  if p_user_id is null then raise exception 'bill_not_found'; end if;
  select * into bill from public.recurring_bills where id=p_bill_id and user_id=p_user_id for update;
  if not found then raise exception 'bill_not_found'; end if;
  if p_due_date is null or not bill.is_active then raise exception 'invalid_payment'; end if;
  select * into period from public.bill_period(bill.frequency,p_due_date);
  if p_due_date <= bill.settled_through
    or exists(select 1 from public.bill_payments where bill_id=bill.id and p_due_date between covers_from and covers_to) then
    raise exception 'already_paid';
  end if;
  if p_source not in ('web','discord_text') then raise exception 'invalid_payment'; end if;
  if bill.card_account_id is not null and p_expense_id is null then raise exception 'card_bill_needs_transfer'; end if;
  if p_expense_id is not null then
    if p_amount is not null or p_paid_on is not null then raise exception 'invalid_payment'; end if;
    select * into paid from public.expenses where id=p_expense_id and user_id=p_user_id for update;
    if not found or paid.status <> 'confirmed' or paid.expense_date > (now() at time zone 'Asia/Bangkok')::date then raise exception 'expense_not_available'; end if;
    if paid.recurring_bill_id is not null and paid.recurring_bill_id <> bill.id then raise exception 'expense_not_available'; end if;
    if exists(select 1 from public.bill_payments where expense_id=paid.id) then raise exception 'expense_already_linked'; end if;
    if bill.card_account_id is not null and not exists(select 1 from public.account_transfers t where t.expense_id=paid.id and t.to_account_id=bill.card_account_id) then
      raise exception 'card_bill_needs_transfer';
    end if;
    -- Link in the ledger only: statement rows remain immutable.
  else
    actual_amount:=coalesce(p_amount,bill.amount);
    actual_date:=coalesce(p_paid_on,(now() at time zone 'Asia/Bangkok')::date);
    if actual_amount <= 0 or actual_amount > 10000000 or actual_amount <> round(actual_amount,2)
      or actual_date < date '2000-01-01' or actual_date > (now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_payment'; end if;
    insert into public.expenses(user_id,amount,merchant_name,expense_date,category,source,status,note,recurring_bill_id)
    values(p_user_id,actual_amount,bill.name,actual_date,bill.category,p_source,'confirmed','จ่ายบิลประจำ งวด '||p_due_date::text,bill.id)
    returning * into paid;
    if bill.account_id is not null and exists(select 1 from public.financial_accounts where id=bill.account_id and user_id=p_user_id and archived_at is null) then
      insert into public.transaction_annotations(user_id,expense_id,account_id) values(p_user_id,paid.id,bill.account_id)
      on conflict(expense_id) do update set account_id=excluded.account_id;
    end if;
  end if;
  insert into public.bill_payments(user_id,bill_id,expense_id,due_date,covers_from,covers_to)
  values(p_user_id,bill.id,paid.id,p_due_date,period.covers_from,period.covers_to);
  -- Paying an older due date must not move the paid-through date back: the web app from before 053 still reads it.
  update public.recurring_bills set last_paid_due_date=greatest(last_paid_due_date,p_due_date) where id=bill.id;
  return paid;
end;
$$;
revoke all on function public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid) from public,anon,authenticated;
grant execute on function public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid) to service_role;

notify pgrst,'reload schema';
commit;
