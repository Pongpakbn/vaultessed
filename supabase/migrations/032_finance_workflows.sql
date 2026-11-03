-- Apply after 031. Payment links do not modify statement-origin transactions.
begin;

create table if not exists public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bill_id uuid not null references public.recurring_bills(id) on delete cascade,
  expense_id uuid not null references public.expenses(id) on delete cascade,
  due_date date not null,
  created_at timestamptz not null default now(),
  unique (bill_id, due_date),
  unique (expense_id)
);
alter table public.bill_payments enable row level security;
revoke all on public.bill_payments from anon, authenticated;
grant select on public.bill_payments to authenticated;
drop policy if exists bill_payments_read_own on public.bill_payments;
create policy bill_payments_read_own on public.bill_payments for select to authenticated using (user_id=auth.uid());

-- Keep the pre-ledger paid-through date only when no payment row can explain it.
alter table public.recurring_bills add column if not exists payment_legacy_floor date;
create or replace function pg_temp.bill_date_from_note(p_note text)
returns date language plpgsql as $$
begin
  if p_note !~ '^จ่ายบิลประจำ งวด [0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  return substring(p_note from 'งวด ([0-9]{4}-[0-9]{2}-[0-9]{2})')::date;
exception when invalid_datetime_format or datetime_field_overflow then return null;
end;
$$;
insert into public.bill_payments(user_id,bill_id,expense_id,due_date)
select distinct on (e.recurring_bill_id, pg_temp.bill_date_from_note(e.note))
  e.user_id,e.recurring_bill_id,e.id,pg_temp.bill_date_from_note(e.note)
from public.expenses e join public.recurring_bills b on b.id=e.recurring_bill_id and b.user_id=e.user_id
where pg_temp.bill_date_from_note(e.note) is not null
order by e.recurring_bill_id, pg_temp.bill_date_from_note(e.note), e.created_at
on conflict do nothing;
update public.recurring_bills b set payment_legacy_floor=b.last_paid_due_date
where b.payment_legacy_floor is null and b.last_paid_due_date is not null
  and not exists(select 1 from public.bill_payments p where p.bill_id=b.id and p.due_date=b.last_paid_due_date);

create or replace function public.refresh_bill_paid_through()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.recurring_bills b set last_paid_due_date=greatest(
    b.payment_legacy_floor,(select max(p.due_date) from public.bill_payments p where p.bill_id=old.bill_id)
  ) where b.id=old.bill_id;
  return old;
end;
$$;
revoke all on function public.refresh_bill_paid_through() from public;
drop trigger if exists bill_payments_after_delete on public.bill_payments;
create trigger bill_payments_after_delete after delete on public.bill_payments for each row execute function public.refresh_bill_paid_through();

create or replace function public.clear_cancelled_bill_payment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.status='confirmed' and new.status<>'confirmed' then
    delete from public.bill_payments where expense_id=new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.clear_cancelled_bill_payment() from public;
drop trigger if exists expenses_clear_cancelled_payment on public.expenses;
create trigger expenses_clear_cancelled_payment after update of status on public.expenses
  for each row execute function public.clear_cancelled_bill_payment();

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
begin
  if p_user_id is null then raise exception 'bill_not_found'; end if;
  select * into bill from public.recurring_bills where id=p_bill_id and user_id=p_user_id for update;
  if not found then raise exception 'bill_not_found'; end if;
  if p_due_date is null or not bill.is_active then raise exception 'invalid_payment'; end if;
  if bill.last_paid_due_date >= p_due_date then raise exception 'already_paid'; end if;
  if p_source not in ('web','line_text','discord_text') then raise exception 'invalid_payment'; end if;
  if p_expense_id is not null then
    if p_amount is not null or p_paid_on is not null then raise exception 'invalid_payment'; end if;
    select * into paid from public.expenses where id=p_expense_id and user_id=p_user_id for update;
    if not found or paid.status <> 'confirmed' or paid.expense_date > (now() at time zone 'Asia/Bangkok')::date then raise exception 'expense_not_available'; end if;
    if paid.recurring_bill_id is not null and paid.recurring_bill_id <> bill.id then raise exception 'expense_not_available'; end if;
    if exists(select 1 from public.bill_payments where expense_id=paid.id) then raise exception 'expense_already_linked'; end if;
    -- Link in the ledger only: statement rows remain immutable.
  else
    actual_amount:=coalesce(p_amount,bill.amount);
    actual_date:=coalesce(p_paid_on,(now() at time zone 'Asia/Bangkok')::date);
    if actual_amount <= 0 or actual_amount > 10000000 or actual_amount <> round(actual_amount,2)
      or actual_date < date '2000-01-01' or actual_date > (now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_payment'; end if;
    insert into public.expenses(user_id,amount,merchant_name,expense_date,category,source,status,note,recurring_bill_id)
    values(p_user_id,actual_amount,bill.name,actual_date,bill.category,p_source,'confirmed','จ่ายบิลประจำ งวด '||p_due_date::text,bill.id)
    returning * into paid;
  end if;
  insert into public.bill_payments(user_id,bill_id,expense_id,due_date) values(p_user_id,bill.id,paid.id,p_due_date);
  update public.recurring_bills set last_paid_due_date=p_due_date where id=bill.id;
  return paid;
end;
$$;
revoke all on function public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid) from public,anon,authenticated;
grant execute on function public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid) to service_role;

create or replace function public.record_bill_payment(
  p_bill_id uuid,p_due_date date,p_amount numeric default null,p_paid_on date default null,p_expense_id uuid default null
)
returns public.expenses language sql security definer set search_path='' as $$
  select public.record_bill_payment_for_user(auth.uid(),p_bill_id,p_due_date,'web',p_amount,p_paid_on,p_expense_id);
$$;
revoke all on function public.record_bill_payment(uuid,date,numeric,date,uuid) from public,anon;
grant execute on function public.record_bill_payment(uuid,date,numeric,date,uuid) to authenticated;

-- Existing LINE/web callers keep their API but now also write the ledger.
create or replace function public.pay_recurring_bill_for_user(p_user_id uuid,p_bill_id uuid,p_due_date date,p_source text)
returns public.expenses language sql security definer set search_path='' as $$
  select public.record_bill_payment_for_user(p_user_id,p_bill_id,p_due_date,p_source);
$$;
revoke all on function public.pay_recurring_bill_for_user(uuid,uuid,date,text) from public,anon,authenticated;
grant execute on function public.pay_recurring_bill_for_user(uuid,uuid,date,text) to service_role;

create or replace function public.copy_previous_month_budgets(p_month date)
returns integer language plpgsql security invoker set search_path='' as $$
declare inserted integer;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_month is null or extract(day from p_month) <> 1 then raise exception 'invalid_month'; end if;
  with written as (
    insert into public.budgets(user_id,category,month_start,amount)
    select auth.uid(),b.category,p_month,b.amount from public.budgets b
    where b.user_id=auth.uid() and b.month_start=(p_month-interval '1 month')::date
    on conflict(user_id,category,month_start) do nothing returning 1
  ) select count(*) into inserted from written;
  return inserted;
end;
$$;
revoke all on function public.copy_previous_month_budgets(date) from public,anon;
grant execute on function public.copy_previous_month_budgets(date) to authenticated;
commit;
