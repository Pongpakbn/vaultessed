-- Bills, installments and credit cards know their accounts. Apply after 046.
-- Safe to re-run. The web app keeps working before this runs: bills and installments save without an
-- account, and credit-card cycle days cannot be saved yet (the form says migration 047 is needed).
begin;

-- 1. Columns ----------------------------------------------------------------------------------------
alter table public.recurring_bills add column if not exists account_id uuid references public.financial_accounts(id) on delete set null;
alter table public.recurring_bills add column if not exists card_account_id uuid references public.financial_accounts(id) on delete set null;
alter table public.installment_plans add column if not exists account_id uuid references public.financial_accounts(id) on delete set null;
alter table public.financial_accounts add column if not exists statement_day smallint;
alter table public.financial_accounts add column if not exists due_day smallint;

alter table public.financial_accounts drop constraint if exists financial_accounts_cycle_days_check;
alter table public.financial_accounts add constraint financial_accounts_cycle_days_check check (
  (statement_day is null or statement_day between 1 and 31)
  and (due_day is null or due_day between 1 and 31)
  and (kind = 'credit_card' or (statement_day is null and due_day is null))
);

-- 2. A bill's accounts must be the owner's, and a card must be a credit card ---------------------
create or replace function public.guard_bill_accounts()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.account_id is not null and not exists(select 1 from public.financial_accounts where id=new.account_id and user_id=new.user_id) then
    raise exception 'account_not_found';
  end if;
  if new.card_account_id is not null and not exists(select 1 from public.financial_accounts where id=new.card_account_id and user_id=new.user_id and kind='credit_card') then
    raise exception 'card_account_invalid';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_bill_accounts() from public;
drop trigger if exists recurring_bills_accounts on public.recurring_bills;
create trigger recurring_bills_accounts before insert or update of account_id,card_account_id on public.recurring_bills
  for each row execute function public.guard_bill_accounts();

-- A card that a bill points at cannot stop being a credit card.
create or replace function public.guard_card_kind()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.kind='credit_card' and new.kind<>'credit_card' and exists(select 1 from public.recurring_bills where card_account_id=old.id) then
    raise exception 'account_is_bill_card';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_card_kind() from public;
drop trigger if exists financial_accounts_card_kind on public.financial_accounts;
create trigger financial_accounts_card_kind before update of kind on public.financial_accounts
  for each row execute function public.guard_card_kind();

-- 3. Removing an account: anything that points at it makes it history, so it is archived ------------
create or replace function public.remove_financial_account(p_id uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.financial_accounts where id=p_id and user_id=uid for update;
  if not found then raise exception 'account_not_found'; end if;
  if exists(select 1 from public.account_transfers where p_id in (from_account_id,to_account_id))
     or exists(select 1 from public.transaction_annotations where account_id=p_id)
     or exists(select 1 from public.recurring_bills where p_id in (account_id,card_account_id))
     or exists(select 1 from public.installment_plans where account_id=p_id) then
    update public.financial_accounts set archived_at=coalesce(archived_at,now()), is_default=false where id=p_id and user_id=uid;
    return 'archived';
  end if;
  delete from public.financial_accounts where id=p_id and user_id=uid;
  return 'deleted';
end;
$$;
revoke all on function public.remove_financial_account(uuid) from public,anon;
grant execute on function public.remove_financial_account(uuid) to authenticated;

-- 4. A card payment is a transfer, so a transfer leg into the card may be linked to that card's bill ---
-- true when the expense already pays a bill that is NOT the card bill of account p_to.
create or replace function public.expense_pays_other_bill(p_expense_id uuid, p_to uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.bill_payments bp join public.recurring_bills b on b.id=bp.bill_id
    where bp.expense_id=p_expense_id and b.card_account_id is distinct from p_to);
$$;
revoke all on function public.expense_pays_other_bill(uuid,uuid) from public,anon,authenticated;

create or replace function public.guard_transfer_integrity()
returns trigger language plpgsql security definer set search_path='' as $$
declare transfer public.account_transfers; transaction_date date;
begin
  if tg_table_name='bill_payments' then
    if exists(select 1 from public.transaction_annotations where expense_id=new.expense_id and kind='transfer')
       and not exists(
         select 1 from public.account_transfers t join public.recurring_bills b on b.id=new.bill_id
         where t.expense_id=new.expense_id and b.card_account_id is not null and b.card_account_id=t.to_account_id) then
      raise exception 'transfer_cannot_pay_bill';
    end if;
    return new;
  end if;
  select t.* into transfer from public.account_transfers t where
    (tg_table_name='expenses' and t.expense_id=new.id) or (tg_table_name='incomes' and t.income_id=new.id);
  if not found then return new; end if;
  transaction_date:=case when tg_table_name='expenses' then (to_jsonb(new)->>'expense_date')::date else (to_jsonb(new)->>'income_date')::date end;
  if new.user_id<>transfer.user_id or new.amount<>transfer.amount or abs(transaction_date-transfer.transfer_date)>3
    or transaction_date>(now() at time zone 'Asia/Bangkok')::date
    or (tg_table_name='expenses' and to_jsonb(new)->>'status'<>'confirmed') then raise exception 'linked_transfer'; end if;
  return new;
end;
$$;
revoke all on function public.guard_transfer_integrity() from public;

create or replace function public.record_account_transfer(p_from uuid,p_to uuid,p_amount numeric,p_date date,p_expense_id uuid default null,p_income_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); outgoing jsonb; incoming jsonb; transfer uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_from=p_to or (select count(*) from public.financial_accounts where id in(p_from,p_to) and user_id=uid)<>2 then raise exception 'invalid_accounts'; end if;
  if p_amount is null or p_amount<=0 or p_amount>10000000 or p_amount<>round(p_amount,2) or p_date is null or p_date<date '2000-01-01' or p_date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_transfer'; end if;
  if p_expense_id is not null then
    outgoing:=public.owned_transaction('expense',p_expense_id);
    if outgoing->>'status'<>'confirmed' or (outgoing->>'amount')::numeric<>p_amount or abs((outgoing->>'expense_date')::date-p_date)>3 or (outgoing->>'expense_date')::date>(now() at time zone 'Asia/Bangkok')::date
      or public.expense_pays_other_bill(p_expense_id,p_to) then raise exception 'invalid_transfer_leg'; end if;
    if exists(select 1 from public.transaction_annotations where (expense_id=p_expense_id and kind<>'normal') or refund_expense_id=p_expense_id) then raise exception 'transaction_already_linked'; end if;
  end if;
  if p_income_id is not null then
    incoming:=public.owned_transaction('income',p_income_id);
    if (incoming->>'amount')::numeric<>p_amount or abs((incoming->>'income_date')::date-p_date)>3 or (incoming->>'income_date')::date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_transfer_leg'; end if;
    if exists(select 1 from public.transaction_annotations where income_id=p_income_id and kind<>'normal') then raise exception 'transaction_already_linked'; end if;
  end if;
  insert into public.account_transfers(user_id,from_account_id,to_account_id,amount,transfer_date,expense_id,income_id)
  values(uid,p_from,p_to,p_amount,p_date,p_expense_id,p_income_id) returning id into transfer;
  if p_expense_id is not null then
    insert into public.transaction_annotations(user_id,expense_id,kind,transfer_id,account_id) values(uid,p_expense_id,'transfer',transfer,p_from)
    on conflict(expense_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  end if;
  if p_income_id is not null then
    insert into public.transaction_annotations(user_id,income_id,kind,transfer_id,account_id) values(uid,p_income_id,'transfer',transfer,p_to)
    on conflict(income_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  end if;
  return transfer;
end;
$$;
revoke all on function public.record_account_transfer(uuid,uuid,numeric,date,uuid,uuid) from public,anon;
grant execute on function public.record_account_transfer(uuid,uuid,numeric,date,uuid,uuid) to authenticated;

create or replace function public.link_transfer_leg(p_transfer_id uuid,p_direction text,p_record_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); transfer public.account_transfers; row_data jsonb;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into transfer from public.account_transfers where id=p_transfer_id and user_id=uid for update;
  if not found then raise exception 'transfer_not_found'; end if;
  row_data:=public.owned_transaction(p_direction,p_record_id);
  if (row_data->>'amount')::numeric<>transfer.amount then raise exception 'invalid_transfer_leg'; end if;
  if exists(select 1 from public.transaction_annotations where ((expense_id=p_record_id and p_direction='expense') or (income_id=p_record_id and p_direction='income')) and kind<>'normal') then raise exception 'transaction_already_linked'; end if;
  if p_direction='expense' then
    if transfer.expense_id is not null or row_data->>'status'<>'confirmed' or abs((row_data->>'expense_date')::date-transfer.transfer_date)>3
      or (row_data->>'expense_date')::date>(now() at time zone 'Asia/Bangkok')::date
      or public.expense_pays_other_bill(p_record_id,transfer.to_account_id)
      or exists(select 1 from public.transaction_annotations where refund_expense_id=p_record_id) then raise exception 'invalid_transfer_leg'; end if;
    update public.account_transfers set expense_id=p_record_id where id=transfer.id;
    insert into public.transaction_annotations(user_id,expense_id,kind,transfer_id,account_id) values(uid,p_record_id,'transfer',transfer.id,transfer.from_account_id)
    on conflict(expense_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  else
    if transfer.income_id is not null or abs((row_data->>'income_date')::date-transfer.transfer_date)>3 or (row_data->>'income_date')::date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_transfer_leg'; end if;
    update public.account_transfers set income_id=p_record_id where id=transfer.id;
    insert into public.transaction_annotations(user_id,income_id,kind,transfer_id,account_id) values(uid,p_record_id,'transfer',transfer.id,transfer.to_account_id)
    on conflict(income_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  end if;
end;
$$;
revoke all on function public.link_transfer_leg(uuid,text,uuid) from public,anon;
grant execute on function public.link_transfer_leg(uuid,text,uuid) to authenticated;

-- 5. Paying a bill ------------------------------------------------------------------------------------
-- Same signature and grants as 032, and the source list 039 left (LINE is gone). New: a card bill is paid only by linking a
-- transfer into that card (paying a card is a transfer, not spending), and a new expense for a bill with
-- an account is tagged with that account.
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
  insert into public.bill_payments(user_id,bill_id,expense_id,due_date) values(p_user_id,bill.id,paid.id,p_due_date);
  update public.recurring_bills set last_paid_due_date=p_due_date where id=bill.id;
  return paid;
end;
$$;
revoke all on function public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid) from public,anon,authenticated;
grant execute on function public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid) to service_role;

-- The web wrapper from 043: account for a new expense = the one chosen, else the bill's, else the default account.
create or replace function public.record_bill_payment_with_account(
  p_bill_id uuid, p_due_date date, p_amount numeric default null, p_paid_on date default null,
  p_expense_id uuid default null, p_account_id uuid default null
) returns public.expenses language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); paid public.expenses; target uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_account_id is not null and not exists(
    select 1 from public.financial_accounts where id=p_account_id and user_id=uid and archived_at is null) then
    raise exception 'account_not_found';
  end if;
  paid:=public.record_bill_payment_for_user(uid,p_bill_id,p_due_date,'web',p_amount,p_paid_on,p_expense_id);
  if p_expense_id is null then
    target:=coalesce(
      p_account_id,
      (select account_id from public.transaction_annotations where expense_id=paid.id),
      (select id from public.financial_accounts where user_id=uid and is_default and archived_at is null));
    if target is not null then
      insert into public.transaction_annotations(user_id,expense_id,account_id) values(uid,paid.id,target)
      on conflict(expense_id) do update set account_id=excluded.account_id;
    end if;
  end if;
  return paid;
end;
$$;
revoke all on function public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid) from public,anon;
grant execute on function public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid) to authenticated;

-- 6. Installment plans with an account --------------------------------------------------------------
drop function if exists public.save_installment_plan(uuid,text,jsonb,boolean);
create or replace function public.save_installment_plan(p_id uuid,p_name text,p_terms jsonb,p_active boolean default true,p_account_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); plan_id uuid; existing public.installment_plans;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 100 or p_terms is null or not public.valid_installment_terms(p_terms) or p_active is null then raise exception 'invalid_installment'; end if;
  if p_account_id is not null and not exists(select 1 from public.financial_accounts where id=p_account_id and user_id=uid) then raise exception 'account_not_found'; end if;
  if p_id is null then
    insert into public.installment_plans(user_id,name,terms,is_active,account_id) values(uid,btrim(p_name),p_terms,p_active,p_account_id) returning id into plan_id;
  else
    select * into existing from public.installment_plans where id=p_id and user_id=uid for update;
    if not found then raise exception 'installment_not_found'; end if;
    -- Paid rows must stay on the original dates and amounts. Future rows may change.
    if exists(select 1 from public.installment_payments p where p.plan_id=p_id and not exists(
      select 1 from jsonb_array_elements(p_terms) new_term join jsonb_array_elements(existing.terms) old_term
        on old_term->>'dueDate'=new_term->>'dueDate' and (old_term->>'amount')::numeric=(new_term->>'amount')::numeric
      where (new_term->>'dueDate')::date=p.due_date
    )) then raise exception 'paid_term_locked'; end if;
    update public.installment_plans set name=btrim(p_name),terms=p_terms,is_active=p_active,account_id=p_account_id,updated_at=now() where id=p_id;
    plan_id:=p_id;
  end if;
  return plan_id;
end;
$$;
revoke all on function public.save_installment_plan(uuid,text,jsonb,boolean,uuid) from public,anon;
grant execute on function public.save_installment_plan(uuid,text,jsonb,boolean,uuid) to authenticated;

notify pgrst,'reload schema';
commit;
