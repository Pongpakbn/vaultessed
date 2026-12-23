-- Record an expense or income together with its account, and pay a bill into an account, each in one
-- transaction. Apply after 042. Safe to re-run. The web app keeps working before this runs: entries
-- without an account are written the old way, and choosing an account says this migration is needed.
begin;

-- 1. Expense with account -----------------------------------------------------------------------------
-- Runs as the caller, so RLS and the table's CHECK constraints apply exactly as for a direct insert.
-- source is always 'web'. The account is tagged through the existing owner-checked RPC, so a foreign
-- account aborts the whole call and no entry is left behind.
create or replace function public.create_expense_with_account(
  p_amount numeric, p_merchant_name text, p_expense_date date, p_category text, p_payment_method text,
  p_status text, p_note text, p_occurred_at timestamptz, p_account_id uuid
) returns public.expenses language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id(); created public.expenses;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_status is null or p_status not in ('pending','confirmed') then raise exception 'invalid_status'; end if;
  if p_account_id is not null and not exists(
    select 1 from public.financial_accounts where id=p_account_id and user_id=uid and archived_at is null) then
    raise exception 'account_not_found';
  end if;
  insert into public.expenses(user_id,amount,merchant_name,expense_date,category,payment_method,source,status,note,occurred_at)
  values(uid,p_amount,p_merchant_name,p_expense_date,p_category,p_payment_method,'web',p_status,p_note,p_occurred_at)
  returning * into created;
  if p_account_id is not null then
    perform public.save_transaction_analysis('expense',created.id,null,p_account_id,null);
  end if;
  return created;
end;
$$;
revoke all on function public.create_expense_with_account(numeric,text,date,text,text,text,text,timestamptz,uuid) from public,anon;
grant execute on function public.create_expense_with_account(numeric,text,date,text,text,text,text,timestamptz,uuid) to authenticated;

-- 2. Income with account -----------------------------------------------------------------------------
create or replace function public.create_income_with_account(
  p_amount numeric, p_income_type text, p_income_date date, p_note text, p_occurred_at timestamptz, p_account_id uuid
) returns public.incomes language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id(); created public.incomes;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_account_id is not null and not exists(
    select 1 from public.financial_accounts where id=p_account_id and user_id=uid and archived_at is null) then
    raise exception 'account_not_found';
  end if;
  insert into public.incomes(user_id,amount,income_date,income_type,source,note,occurred_at)
  values(uid,p_amount,p_income_date,p_income_type,'web',p_note,p_occurred_at)
  returning * into created;
  if p_account_id is not null then
    perform public.save_transaction_analysis('income',created.id,null,p_account_id,null);
  end if;
  return created;
end;
$$;
revoke all on function public.create_income_with_account(numeric,text,date,text,timestamptz,uuid) from public,anon;
grant execute on function public.create_income_with_account(numeric,text,date,text,timestamptz,uuid) to authenticated;

-- 3. Bill payment with account --------------------------------------------------------------------------
-- A wrapper around the existing record_bill_payment_for_user (whose signature and grants stay as they
-- are). When it creates a new expense and an account is given, the expense is tagged in the same
-- transaction. Linking an existing expense never changes that expense's account.
create or replace function public.record_bill_payment_with_account(
  p_bill_id uuid, p_due_date date, p_amount numeric default null, p_paid_on date default null,
  p_expense_id uuid default null, p_account_id uuid default null
) returns public.expenses language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); paid public.expenses;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_account_id is not null and not exists(
    select 1 from public.financial_accounts where id=p_account_id and user_id=uid and archived_at is null) then
    raise exception 'account_not_found';
  end if;
  paid:=public.record_bill_payment_for_user(uid,p_bill_id,p_due_date,'web',p_amount,p_paid_on,p_expense_id);
  if p_expense_id is null and p_account_id is not null then
    insert into public.transaction_annotations(user_id,expense_id,account_id) values(uid,paid.id,p_account_id)
    on conflict(expense_id) do update set account_id=excluded.account_id;
  end if;
  return paid;
end;
$$;
revoke all on function public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid) from public,anon;
grant execute on function public.record_bill_payment_with_account(uuid,date,numeric,date,uuid,uuid) to authenticated;

notify pgrst,'reload schema';
commit;
