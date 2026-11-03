-- Apply after 032. Analysis is kept outside immutable statement transactions.
begin;
alter table public.expenses add column if not exists occurred_at timestamptz;
alter table public.incomes add column if not exists occurred_at timestamptz;
create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check(length(btrim(name)) between 1 and 60), created_at timestamptz not null default now(),
  unique(user_id,name)
);
alter table public.financial_accounts enable row level security;
drop policy if exists accounts_own on public.financial_accounts;
create policy accounts_own on public.financial_accounts to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.financial_accounts from anon,authenticated;
grant select,insert,update on public.financial_accounts to authenticated;
grant select on public.financial_accounts to service_role;

create table if not exists public.account_transfers (
  id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
  from_account_id uuid not null references public.financial_accounts(id),
  to_account_id uuid not null references public.financial_accounts(id),
  amount numeric(12,2) not null check(amount>0 and amount<=10000000), transfer_date date not null,
  expense_id uuid unique references public.expenses(id) on delete set null,
  income_id uuid unique references public.incomes(id) on delete set null,
  created_at timestamptz not null default now(),check(from_account_id<>to_account_id)
);
alter table public.account_transfers enable row level security;
drop policy if exists transfers_read_own on public.account_transfers;
create policy transfers_read_own on public.account_transfers for select to authenticated using(user_id=auth.uid());
revoke all on public.account_transfers from anon,authenticated;
grant select on public.account_transfers to authenticated,service_role;

create table if not exists public.transaction_annotations (
  id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
  expense_id uuid unique references public.expenses(id) on delete cascade,
  income_id uuid unique references public.incomes(id) on delete cascade,
  analysis_category text check(length(analysis_category) between 1 and 60),
  account_id uuid references public.financial_accounts(id),
  kind text not null default 'normal' check(kind in ('normal','transfer','refund')),
  transfer_id uuid references public.account_transfers(id) on delete set null,
  refund_expense_id uuid references public.expenses(id) on delete restrict,
  balance_treatment text not null default 'auto' check(balance_treatment in ('auto','included','after')),
  balance_anchor timestamptz,
  created_at timestamptz not null default now(),
  check((expense_id is null)<>(income_id is null)),
  check((kind='normal' and transfer_id is null and refund_expense_id is null)
    or (kind='transfer' and transfer_id is not null and refund_expense_id is null)
    or (kind='refund' and income_id is not null and refund_expense_id is not null and transfer_id is null)),
  check((balance_treatment='auto' and balance_anchor is null) or (balance_treatment<>'auto' and balance_anchor is not null))
);
create index if not exists annotations_refund_expense_idx on public.transaction_annotations(refund_expense_id) where refund_expense_id is not null;
create index if not exists annotations_user_idx on public.transaction_annotations(user_id,id);
create index if not exists transfers_user_idx on public.account_transfers(user_id,transfer_date,id);
alter table public.transaction_annotations enable row level security;
drop policy if exists annotations_read_own on public.transaction_annotations;
create policy annotations_read_own on public.transaction_annotations for select to authenticated using(user_id=auth.uid());
revoke all on public.transaction_annotations from anon,authenticated;
grant select on public.transaction_annotations to authenticated,service_role;

create or replace view public.transaction_analysis with (security_invoker=true) as
select a.*, ac.name as account_name,
  coalesce(original_annotation.analysis_category,original_expense.category) as refund_category
from public.transaction_annotations a
left join public.financial_accounts ac on ac.id=a.account_id and ac.user_id=a.user_id
left join public.expenses original_expense on original_expense.id=a.refund_expense_id and original_expense.user_id=a.user_id
left join public.transaction_annotations original_annotation on original_annotation.expense_id=a.refund_expense_id and original_annotation.user_id=a.user_id;
grant select on public.transaction_analysis to authenticated,service_role;

create or replace function public.owned_transaction(p_direction text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare row_data jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_direction='expense' then select to_jsonb(e) into row_data from public.expenses e where id=p_id and user_id=auth.uid() for update;
  elsif p_direction='income' then select to_jsonb(i) into row_data from public.incomes i where id=p_id and user_id=auth.uid() for update;
  else raise exception 'invalid_direction'; end if;
  if row_data is null then raise exception 'transaction_not_found'; end if;
  return row_data;
end;
$$;
revoke all on function public.owned_transaction(text,uuid) from public,anon,authenticated;

create or replace function public.save_transaction_analysis(p_direction text,p_id uuid,p_category text default null,p_account_id uuid default null,p_balance_treatment text default null)
returns void language plpgsql security definer set search_path='' as $$
declare anchor timestamptz; treatment text; current_annotation public.transaction_annotations;
begin
  perform public.owned_transaction(p_direction,p_id);
  if p_account_id is not null and not exists(select 1 from public.financial_accounts where id=p_account_id and user_id=auth.uid()) then raise exception 'account_not_found'; end if;
  if p_category is not null and (
    (p_direction='expense' and p_category not in ('อาหาร','เดินทาง','ช้อปปิ้ง','บิล','สุขภาพ','บันเทิง','การศึกษา','ที่อยู่อาศัย','อื่น ๆ'))
    or (p_direction='income' and p_category not in ('เงินเดือน','โบนัส','ฟรีแลนซ์','ขายของ','ดอกเบี้ย/เงินปันผล','อื่น ๆ'))
  ) then raise exception 'invalid_category'; end if;
  select * into current_annotation from public.transaction_annotations where (expense_id=p_id and p_direction='expense') or (income_id=p_id and p_direction='income');
  treatment:=coalesce(p_balance_treatment,current_annotation.balance_treatment,'auto');
  if treatment not in ('auto','included','after') then raise exception 'invalid_balance_treatment'; end if;
  if p_balance_treatment is null then anchor:=current_annotation.balance_anchor;
  elsif treatment<>'auto' then
    select balance_as_of into anchor from public.financial_settings where user_id=auth.uid();
    if anchor is null then raise exception 'balance_not_configured'; end if;
  end if;
  if current_annotation.kind='transfer' and current_annotation.account_id is distinct from p_account_id then raise exception 'transfer_account_locked'; end if;
  if p_direction='expense' then
    insert into public.transaction_annotations(user_id,expense_id,analysis_category,account_id,balance_treatment,balance_anchor)
    values(auth.uid(),p_id,p_category,p_account_id,treatment,anchor)
    on conflict(expense_id) do update set analysis_category=excluded.analysis_category,account_id=excluded.account_id,balance_treatment=excluded.balance_treatment,balance_anchor=excluded.balance_anchor;
  else
    insert into public.transaction_annotations(user_id,income_id,analysis_category,account_id,balance_treatment,balance_anchor)
    values(auth.uid(),p_id,p_category,p_account_id,treatment,anchor)
    on conflict(income_id) do update set analysis_category=excluded.analysis_category,account_id=excluded.account_id,balance_treatment=excluded.balance_treatment,balance_anchor=excluded.balance_anchor;
  end if;
end;
$$;
revoke all on function public.save_transaction_analysis(text,uuid,text,uuid,text) from public,anon;
grant execute on function public.save_transaction_analysis(text,uuid,text,uuid,text) to authenticated;

create or replace function public.record_refund(p_expense_id uuid,p_amount numeric default null,p_date date default null,p_income_id uuid default null,p_account_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare original jsonb; incoming jsonb; actual_amount numeric; actual_date date; recorded_income_id uuid; refunded numeric; account uuid;
begin
  original:=public.owned_transaction('expense',p_expense_id);
  if original->>'status'<>'confirmed' or exists(select 1 from public.transaction_annotations where expense_id=p_expense_id and kind='transfer') then raise exception 'expense_not_available'; end if;
  if p_account_id is not null and not exists(select 1 from public.financial_accounts where id=p_account_id and user_id=auth.uid()) then raise exception 'account_not_found'; end if;
  if p_income_id is not null then
    incoming:=public.owned_transaction('income',p_income_id);
    if p_amount is not null or p_date is not null then raise exception 'invalid_refund'; end if;
    if exists(select 1 from public.transaction_annotations where income_id=p_income_id and kind<>'normal') then raise exception 'transaction_already_linked'; end if;
    actual_amount:=(incoming->>'amount')::numeric; actual_date:=(incoming->>'income_date')::date; recorded_income_id:=p_income_id;
  else actual_amount:=p_amount; actual_date:=p_date; end if;
  if actual_amount is null or actual_amount<=0 or actual_amount>10000000 or actual_amount<>round(actual_amount,2)
    or actual_date is null or actual_date<(original->>'expense_date')::date or actual_date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_refund'; end if;
  select coalesce(sum(i.amount),0) into refunded from public.transaction_annotations a join public.incomes i on i.id=a.income_id
    where a.refund_expense_id=p_expense_id and a.kind='refund';
  if refunded+actual_amount>(original->>'amount')::numeric then raise exception 'refund_exceeds_expense'; end if;
  select account_id into account from public.transaction_annotations where expense_id=p_expense_id;
  account:=coalesce(p_account_id,account);
  if recorded_income_id is null then
    insert into public.incomes(user_id,amount,income_date,income_type,source,note)
    values(auth.uid(),actual_amount,actual_date,'อื่น ๆ','web',left('เงินคืนจาก '||coalesce(original->>'merchant_name','รายจ่ายเดิม'),200)) returning id into recorded_income_id;
  end if;
  insert into public.transaction_annotations(user_id,income_id,kind,refund_expense_id,account_id)
  values(auth.uid(),recorded_income_id,'refund',p_expense_id,account)
  on conflict(income_id) do update set kind='refund',refund_expense_id=excluded.refund_expense_id,account_id=coalesce(excluded.account_id,public.transaction_annotations.account_id);
  return recorded_income_id;
end;
$$;
revoke all on function public.record_refund(uuid,numeric,date,uuid,uuid) from public,anon;
grant execute on function public.record_refund(uuid,numeric,date,uuid,uuid) to authenticated;

create or replace function public.clear_refund_link(p_income_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.owned_transaction('income',p_income_id);
  update public.transaction_annotations set kind='normal',refund_expense_id=null where income_id=p_income_id and user_id=auth.uid() and kind='refund';
end;
$$;
revoke all on function public.clear_refund_link(uuid) from public,anon;
grant execute on function public.clear_refund_link(uuid) to authenticated;

create or replace function public.record_account_transfer(p_from uuid,p_to uuid,p_amount numeric,p_date date,p_expense_id uuid default null,p_income_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare outgoing jsonb; incoming jsonb; transfer uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_from=p_to or (select count(*) from public.financial_accounts where id in(p_from,p_to) and user_id=auth.uid())<>2 then raise exception 'invalid_accounts'; end if;
  if p_amount is null or p_amount<=0 or p_amount>10000000 or p_amount<>round(p_amount,2) or p_date is null or p_date<date '2000-01-01' or p_date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_transfer'; end if;
  if p_expense_id is not null then
    outgoing:=public.owned_transaction('expense',p_expense_id);
    if outgoing->>'status'<>'confirmed' or (outgoing->>'amount')::numeric<>p_amount or abs((outgoing->>'expense_date')::date-p_date)>3 or (outgoing->>'expense_date')::date>(now() at time zone 'Asia/Bangkok')::date
      or exists(select 1 from public.bill_payments where expense_id=p_expense_id) then raise exception 'invalid_transfer_leg'; end if;
    if exists(select 1 from public.transaction_annotations where (expense_id=p_expense_id and kind<>'normal') or refund_expense_id=p_expense_id) then raise exception 'transaction_already_linked'; end if;
  end if;
  if p_income_id is not null then
    incoming:=public.owned_transaction('income',p_income_id);
    if (incoming->>'amount')::numeric<>p_amount or abs((incoming->>'income_date')::date-p_date)>3 or (incoming->>'income_date')::date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_transfer_leg'; end if;
    if exists(select 1 from public.transaction_annotations where income_id=p_income_id and kind<>'normal') then raise exception 'transaction_already_linked'; end if;
  end if;
  insert into public.account_transfers(user_id,from_account_id,to_account_id,amount,transfer_date,expense_id,income_id)
  values(auth.uid(),p_from,p_to,p_amount,p_date,p_expense_id,p_income_id) returning id into transfer;
  if p_expense_id is not null then
    insert into public.transaction_annotations(user_id,expense_id,kind,transfer_id,account_id) values(auth.uid(),p_expense_id,'transfer',transfer,p_from)
    on conflict(expense_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  end if;
  if p_income_id is not null then
    insert into public.transaction_annotations(user_id,income_id,kind,transfer_id,account_id) values(auth.uid(),p_income_id,'transfer',transfer,p_to)
    on conflict(income_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  end if;
  return transfer;
end;
$$;
revoke all on function public.record_account_transfer(uuid,uuid,numeric,date,uuid,uuid) from public,anon;
grant execute on function public.record_account_transfer(uuid,uuid,numeric,date,uuid,uuid) to authenticated;

create or replace function public.link_transfer_leg(p_transfer_id uuid,p_direction text,p_record_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare transfer public.account_transfers; row_data jsonb;
begin
  select * into transfer from public.account_transfers where id=p_transfer_id and user_id=auth.uid() for update;
  if not found then raise exception 'transfer_not_found'; end if;
  row_data:=public.owned_transaction(p_direction,p_record_id);
  if (row_data->>'amount')::numeric<>transfer.amount then raise exception 'invalid_transfer_leg'; end if;
  if exists(select 1 from public.transaction_annotations where ((expense_id=p_record_id and p_direction='expense') or (income_id=p_record_id and p_direction='income')) and kind<>'normal') then raise exception 'transaction_already_linked'; end if;
  if p_direction='expense' then
    if transfer.expense_id is not null or row_data->>'status'<>'confirmed' or abs((row_data->>'expense_date')::date-transfer.transfer_date)>3
      or (row_data->>'expense_date')::date>(now() at time zone 'Asia/Bangkok')::date
      or exists(select 1 from public.bill_payments where expense_id=p_record_id)
      or exists(select 1 from public.transaction_annotations where refund_expense_id=p_record_id) then raise exception 'invalid_transfer_leg'; end if;
    update public.account_transfers set expense_id=p_record_id where id=transfer.id;
    insert into public.transaction_annotations(user_id,expense_id,kind,transfer_id,account_id) values(auth.uid(),p_record_id,'transfer',transfer.id,transfer.from_account_id)
    on conflict(expense_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  else
    if transfer.income_id is not null or abs((row_data->>'income_date')::date-transfer.transfer_date)>3 or (row_data->>'income_date')::date>(now() at time zone 'Asia/Bangkok')::date then raise exception 'invalid_transfer_leg'; end if;
    update public.account_transfers set income_id=p_record_id where id=transfer.id;
    insert into public.transaction_annotations(user_id,income_id,kind,transfer_id,account_id) values(auth.uid(),p_record_id,'transfer',transfer.id,transfer.to_account_id)
    on conflict(income_id) do update set kind='transfer',transfer_id=excluded.transfer_id,account_id=excluded.account_id;
  end if;
end;
$$;
revoke all on function public.link_transfer_leg(uuid,text,uuid) from public,anon;
grant execute on function public.link_transfer_leg(uuid,text,uuid) to authenticated;

create or replace function public.reset_transfer_annotations()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.transaction_annotations set kind='normal',transfer_id=null where transfer_id=old.id;
  return old;
end;
$$;
revoke all on function public.reset_transfer_annotations() from public;
drop trigger if exists transfers_before_delete on public.account_transfers;
create trigger transfers_before_delete before delete on public.account_transfers for each row execute function public.reset_transfer_annotations();
create or replace function public.remove_account_transfer(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from public.account_transfers where id=p_id and user_id=auth.uid();
  if not found then raise exception 'transfer_not_found'; end if;
end;
$$;
revoke all on function public.remove_account_transfer(uuid) from public,anon;
grant execute on function public.remove_account_transfer(uuid) to authenticated;

create or replace function public.guard_linked_refunds()
returns trigger language plpgsql security definer set search_path='' as $$
declare original public.expenses; refunded numeric;
begin
  if tg_table_name='expenses' then
    select coalesce(sum(i.amount),0) into refunded from public.transaction_annotations a join public.incomes i on i.id=a.income_id where a.refund_expense_id=new.id and a.kind='refund';
    if refunded>0 and (new.amount<refunded or new.status<>'confirmed' or new.user_id<>old.user_id
      or exists(select 1 from public.transaction_annotations a join public.incomes i on i.id=a.income_id where a.refund_expense_id=new.id and i.income_date<new.expense_date)) then raise exception 'linked_refunds'; end if;
  else
    select e.* into original from public.expenses e join public.transaction_annotations a on a.refund_expense_id=e.id where a.income_id=new.id and a.kind='refund' for update of e;
    if found then
      select coalesce(sum(i.amount),0) into refunded from public.transaction_annotations a join public.incomes i on i.id=a.income_id where a.refund_expense_id=original.id and a.kind='refund' and i.id<>new.id;
      if new.amount+refunded>original.amount or new.income_date<original.expense_date or new.income_date>(now() at time zone 'Asia/Bangkok')::date or new.user_id<>old.user_id then raise exception 'refund_exceeds_expense'; end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_linked_refunds() from public;
drop trigger if exists expenses_refund_integrity on public.expenses;
create trigger expenses_refund_integrity before update on public.expenses for each row execute function public.guard_linked_refunds();
drop trigger if exists incomes_refund_integrity on public.incomes;
create trigger incomes_refund_integrity before update on public.incomes for each row execute function public.guard_linked_refunds();

create or replace function public.guard_occurrence_time()
returns trigger language plpgsql set search_path='' as $$
declare transaction_date date;
begin
  transaction_date:=case when tg_table_name='expenses' then (to_jsonb(new)->>'expense_date')::date else (to_jsonb(new)->>'income_date')::date end;
  if new.occurred_at is not null and (new.occurred_at at time zone 'Asia/Bangkok')::date<>transaction_date then raise exception 'invalid_occurrence_time'; end if;
  return new;
end;
$$;
revoke all on function public.guard_occurrence_time() from public;
drop trigger if exists expenses_occurrence_time on public.expenses;
create trigger expenses_occurrence_time before insert or update on public.expenses for each row execute function public.guard_occurrence_time();
drop trigger if exists incomes_occurrence_time on public.incomes;
create trigger incomes_occurrence_time before insert or update on public.incomes for each row execute function public.guard_occurrence_time();

-- A linked leg cannot drift away from its transfer or also pay a bill.
create or replace function public.guard_transfer_integrity()
returns trigger language plpgsql security definer set search_path='' as $$
declare transfer public.account_transfers; transaction_date date;
begin
  if tg_table_name='bill_payments' then
    if exists(select 1 from public.transaction_annotations where expense_id=new.expense_id and kind='transfer') then raise exception 'transfer_cannot_pay_bill'; end if;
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
drop trigger if exists expenses_transfer_integrity on public.expenses;
create trigger expenses_transfer_integrity before update on public.expenses for each row execute function public.guard_transfer_integrity();
drop trigger if exists incomes_transfer_integrity on public.incomes;
create trigger incomes_transfer_integrity before update on public.incomes for each row execute function public.guard_transfer_integrity();
drop trigger if exists bills_transfer_integrity on public.bill_payments;
create trigger bills_transfer_integrity before insert or update on public.bill_payments for each row execute function public.guard_transfer_integrity();
commit;
