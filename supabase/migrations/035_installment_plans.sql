-- Finite, variable monthly obligations. Amounts come from the provider's bill,
-- not from an assumed interest formula. Apply after 034 before deploying code.
begin;

create or replace function public.valid_installment_terms(p_terms jsonb)
returns boolean language plpgsql immutable strict set search_path='' as $$
declare item jsonb; first_due date; due date; month_start date; expected date; amount numeric; idx integer:=0;
begin
  if jsonb_typeof(p_terms)<>'array' or jsonb_array_length(p_terms) not between 1 and 120 then return false; end if;
  for item in select value from jsonb_array_elements(p_terms) loop
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'amount') is distinct from 'number'
      or coalesce(item->>'dueDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
    due:=(item->>'dueDate')::date;
    amount:=(item->>'amount')::numeric;
    if due<date '2000-01-01' or due>date '2200-12-31' or amount<=0 or amount>10000000 or amount<>round(amount,2) then return false; end if;
    if idx=0 then first_due:=due; end if;
    month_start:=(date_trunc('month',first_due)+make_interval(months=>idx))::date;
    expected:=month_start+least(extract(day from first_due)::integer,extract(day from month_start+interval '1 month - 1 day')::integer)-1;
    if due<>expected then return false; end if;
    idx:=idx+1;
  end loop;
  return true;
exception when others then return false;
end;
$$;
revoke all on function public.valid_installment_terms(jsonb) from public,anon,authenticated;

create table if not exists public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check(length(btrim(name)) between 1 and 100),
  terms jsonb not null check(public.valid_installment_terms(terms)),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.installment_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.installment_plans(id) on delete cascade,
  due_date date not null,
  expense_id uuid not null unique references public.expenses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(plan_id,due_date)
);
create index if not exists installment_plans_owner_idx on public.installment_plans(user_id,id);
create unique index if not exists installment_plans_name_idx on public.installment_plans(user_id,lower(btrim(name)));
create index if not exists installment_payments_owner_idx on public.installment_payments(user_id,plan_id);
alter table public.installment_plans enable row level security;
alter table public.installment_payments enable row level security;
revoke all on public.installment_plans,public.installment_payments from public,anon,authenticated;
grant select on public.installment_plans,public.installment_payments to authenticated,service_role;
drop policy if exists installment_plans_own on public.installment_plans;
create policy installment_plans_own on public.installment_plans for select to authenticated using(user_id=auth.uid());
drop policy if exists installment_payments_own on public.installment_payments;
create policy installment_payments_own on public.installment_payments for select to authenticated using(user_id=auth.uid());

create or replace function public.save_installment_plan(p_id uuid,p_name text,p_terms jsonb,p_active boolean default true)
returns uuid language plpgsql security definer set search_path='' as $$
declare plan_id uuid; existing public.installment_plans;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 100 or p_terms is null or not public.valid_installment_terms(p_terms) or p_active is null then raise exception 'invalid_installment'; end if;
  if p_id is null then
    insert into public.installment_plans(user_id,name,terms,is_active) values(auth.uid(),btrim(p_name),p_terms,p_active) returning id into plan_id;
  else
    select * into existing from public.installment_plans where id=p_id and user_id=auth.uid() for update;
    if not found then raise exception 'installment_not_found'; end if;
    -- Paid rows must stay on the original dates and amounts. Future rows may change.
    if exists(select 1 from public.installment_payments p where p.plan_id=p_id and not exists(
      select 1 from jsonb_array_elements(p_terms) new_term join jsonb_array_elements(existing.terms) old_term
        on old_term->>'dueDate'=new_term->>'dueDate' and (old_term->>'amount')::numeric=(new_term->>'amount')::numeric
      where (new_term->>'dueDate')::date=p.due_date
    )) then raise exception 'paid_term_locked'; end if;
    update public.installment_plans set name=btrim(p_name),terms=p_terms,is_active=p_active,updated_at=now() where id=p_id;
    plan_id:=p_id;
  end if;
  return plan_id;
end;
$$;
revoke all on function public.save_installment_plan(uuid,text,jsonb,boolean) from public,anon;
grant execute on function public.save_installment_plan(uuid,text,jsonb,boolean) to authenticated;

create or replace function public.link_installment_payment(p_plan_id uuid,p_due_date date,p_expense_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare plan public.installment_plans; expense public.expenses; expected numeric; payment_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into plan from public.installment_plans where id=p_plan_id and user_id=auth.uid() for update;
  if not found or not plan.is_active then raise exception 'installment_not_found'; end if;
  select (value->>'amount')::numeric into expected from jsonb_array_elements(plan.terms) where (value->>'dueDate')::date=p_due_date;
  if expected is null then raise exception 'invalid_installment'; end if;
  select * into expense from public.expenses where id=p_expense_id and user_id=auth.uid() for update;
  if not found or expense.status<>'confirmed' or expense.expense_date>(now() at time zone 'Asia/Bangkok')::date
    or expense.recurring_bill_id is not null
    or exists(select 1 from public.transaction_annotations where expense_id=p_expense_id and kind='transfer')
    or exists(select 1 from public.bill_payments where expense_id=p_expense_id) then raise exception 'expense_not_available'; end if;
  if exists(select 1 from public.installment_payments where expense_id=p_expense_id or (plan_id=p_plan_id and due_date=p_due_date)) then raise exception 'already_linked'; end if;
  if expense.amount<>expected then raise exception 'amount_mismatch'; end if;
  insert into public.installment_payments(user_id,plan_id,due_date,expense_id) values(auth.uid(),p_plan_id,p_due_date,p_expense_id) returning id into payment_id;
  return payment_id;
end;
$$;
revoke all on function public.link_installment_payment(uuid,date,uuid) from public,anon;
grant execute on function public.link_installment_payment(uuid,date,uuid) to authenticated;

create or replace function public.unlink_installment_payment(p_payment_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from public.installment_payments where id=p_payment_id and user_id=auth.uid();
  if not found then raise exception 'installment_not_found'; end if;
end;
$$;
revoke all on function public.unlink_installment_payment(uuid) from public,anon;
grant execute on function public.unlink_installment_payment(uuid) to authenticated;

-- Deleting or unconfirming the source payment reopens the installment.
-- Edits must not silently invalidate the full-payment match.
create or replace function public.guard_installment_expense()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.installment_payments where expense_id=old.id) then
    if new.status<>'confirmed' then
      delete from public.installment_payments where expense_id=old.id;
    elsif new.amount<>old.amount or new.user_id<>old.user_id or new.expense_date<>old.expense_date or new.recurring_bill_id is distinct from old.recurring_bill_id then
      raise exception 'paid_term_locked';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_installment_expense() from public;
drop trigger if exists expenses_guard_installment on public.expenses;
create trigger expenses_guard_installment before update on public.expenses for each row execute function public.guard_installment_expense();

-- Serialize on the expense so another flow cannot reuse it as a bill or transfer.
create or replace function public.guard_installment_reuse()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.expense_id is not null then
    perform 1 from public.expenses where id=new.expense_id for update;
    if exists(select 1 from public.installment_payments where expense_id=new.expense_id) then raise exception 'expense_already_linked'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_installment_reuse() from public;
drop trigger if exists bill_payments_guard_installment on public.bill_payments;
create trigger bill_payments_guard_installment before insert or update on public.bill_payments for each row execute function public.guard_installment_reuse();
drop trigger if exists annotations_guard_installment on public.transaction_annotations;
create trigger annotations_guard_installment before insert or update on public.transaction_annotations
for each row when(new.kind='transfer') execute function public.guard_installment_reuse();
commit;
